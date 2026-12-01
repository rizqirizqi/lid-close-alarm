// Release builds on Windows use the GUI subsystem so Task Scheduler / Explorer
// launches do not flash a console window. Debug builds keep a console for logs.
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod alarm;
mod config;
mod ipc;
mod platform;
mod state;
mod system_volume;
mod unlock_ui;

#[cfg(target_os = "windows")]
mod windows_cmd;

use anyhow::{Context, Result};
use clap::Parser;
use config::AppConfig;
use ipc::{external_unlock_is_claimed, AppContext, DaemonEvent};
use parking_lot::RwLock;
use platform::{LidEvent, PlatformEvent, PlatformMonitor, SleepInhibitor};
use state::StateMachine;
use system_volume::SystemVolumeGuard;
use std::fs::OpenOptions;
use std::io::Write;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::mpsc;
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};
use unlock_ui::{UnlockResult, UnlockUiController};

#[derive(Parser, Debug)]
#[command(name = "lid-close-alarm-daemon", about = "Lid close alarm background service")]
struct Cli {
    /// Run in foreground (do not daemonize)
    #[arg(long, default_value_t = false)]
    foreground: bool,

    /// Simulate a lid-close event for testing
    #[arg(long, default_value_t = false)]
    simulate_lid_close: bool,
}

fn external_unlock_env() -> bool {
    matches!(
        std::env::var("LID_CLOSE_ALARM_EXTERNAL_UNLOCK").as_deref(),
        Ok("1") | Ok("true") | Ok("TRUE")
    )
}

struct RuntimeHandles {
    sleep_inhibitor: Option<SleepInhibitor>,
    system_volume: Option<SystemVolumeGuard>,
    unlock_ui: Option<UnlockUiController>,
    external_unlock_until_ms: Arc<std::sync::atomic::AtomicU64>,
    last_external_unlock: bool,
}

impl RuntimeHandles {
    fn uses_external_unlock(&self) -> bool {
        external_unlock_env() || external_unlock_is_claimed(&self.external_unlock_until_ms)
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();
    init_logging()?;

    let mut config = AppConfig::load()?;
    config.ensure_ipc_token();

    let port = config.ipc_port.unwrap_or_else(|| pick_port());
    config.ipc_port = Some(port);
    config.save()?;

    tracing::info!("starting lid-close-alarm-daemon v{}", config::DAEMON_VERSION);

    let alarm = alarm::shared_alarm()?;
    let state = Arc::new(RwLock::new(StateMachine::default()));
    let config = Arc::new(RwLock::new(config));
    let (event_tx, mut event_rx) = mpsc::unbounded_channel::<DaemonEvent>();

    let mut monitor = PlatformMonitor::start().await?;
    {
        let mut sm = state.write();
        sm.lid_closed = monitor.initial_lid_closed();
        sm.is_docked = monitor.initial_docked();
        tracing::info!(
            lid_closed = sm.lid_closed,
            is_docked = sm.is_docked,
            "platform initial state"
        );
        if config.read().enabled && config.read().password_is_set() {
            sm.set_armed(true);
        }
    }

    let external_unlock_until_ms = Arc::new(std::sync::atomic::AtomicU64::new(0));

    let ctx = AppContext {
        config: Arc::clone(&config),
        state: Arc::clone(&state),
        events: event_tx.clone(),
        external_unlock_until_ms: Arc::clone(&external_unlock_until_ms),
    };

    let ipc_ctx = ctx.clone();
    let ipc_handle = tokio::spawn(async move {
        if let Err(error) = ipc::start_server(ipc_ctx, port).await {
            tracing::error!("IPC server exited: {error:#}");
        }
    });

    let mut runtime = RuntimeHandles {
        sleep_inhibitor: None,
        system_volume: None,
        unlock_ui: None,
        external_unlock_until_ms,
        last_external_unlock: external_unlock_env(),
    };

    if !external_unlock_env() {
        let verify_config = Arc::clone(&config);
        runtime.unlock_ui = Some(unlock_ui::spawn_unlock_ui(move |password| {
            verify_config.read().verify_password(password)
        }));
    }

    if cli.simulate_lid_close {
        let _ = event_tx.send(DaemonEvent::SimulateLidClose);
    }

    loop {
        tokio::select! {
            Some(platform_event) = monitor.recv() => {
                match platform_event {
                    PlatformEvent::Lid(lid_event) => {
                        handle_lid_event(lid_event, &config, &state, &event_tx).await?;
                    }
                    PlatformEvent::Docked(docked) => {
                        tracing::info!(is_docked = docked, "docked state changed");
                        state.write().is_docked = docked;
                    }
                }
            }
            Some(event) = event_rx.recv() => {
                handle_daemon_event(event, &config, &state, &alarm, &event_tx, &mut runtime).await?;
            }
            _ = tokio::time::sleep(Duration::from_millis(100)) => {
                state.write().tick_cooldown();
                sync_unlock_ownership(&state, &mut runtime);
                if let Some(guard) = runtime.system_volume.as_mut() {
                    guard.enforce();
                }
                poll_unlock_result(&state, &config, &alarm, &mut runtime).await?;
            }
        }

        if ipc_handle.is_finished() {
            anyhow::bail!("IPC server stopped unexpectedly");
        }
    }
}

async fn handle_lid_event(
    event: LidEvent,
    config: &Arc<RwLock<AppConfig>>,
    state: &Arc<RwLock<StateMachine>>,
    event_tx: &mpsc::UnboundedSender<DaemonEvent>,
) -> Result<()> {
    match event {
        LidEvent::Closed => {
            state.write().lid_closed = true;
            tracing::info!("lid closed");
            maybe_trigger_alarm(config, state, event_tx).await?;
        }
        LidEvent::Opened => {
            state.write().lid_closed = false;
            tracing::info!("lid opened");
        }
    }
    Ok(())
}

async fn handle_daemon_event(
    event: DaemonEvent,
    config: &Arc<RwLock<AppConfig>>,
    state: &Arc<RwLock<StateMachine>>,
    alarm: &alarm::SharedAlarm,
    event_tx: &mpsc::UnboundedSender<DaemonEvent>,
    runtime: &mut RuntimeHandles,
) -> Result<()> {
    match event {
        DaemonEvent::Arm => {
            state.write().set_armed(true);
            tracing::info!("armed");
        }
        DaemonEvent::Disarm => {
            stop_alarm(config, state, alarm, runtime).await?;
            state.write().set_armed(false);
            tracing::info!("disarmed");
        }
        DaemonEvent::StartAlarm => {
            start_alarm(config, state, alarm, runtime).await?;
        }
        DaemonEvent::StopAlarm { from_password } => {
            stop_alarm(config, state, alarm, runtime).await?;
            if from_password {
                state.write().disarm_with_password();
            }
        }
        DaemonEvent::TestAlarm => {
            let cfg = config.read();
            let path = cfg.resolve_sound_path();
            drop(cfg);
            alarm
                .lock()
                .play_test(&path, alarm::ALARM_VOLUME)
                .context("test alarm failed")?;
        }
        DaemonEvent::SimulateLidClose => {
            state.write().lid_closed = true;
            maybe_trigger_alarm(config, state, event_tx).await?;
        }
    }
    Ok(())
}

async fn maybe_trigger_alarm(
    config: &Arc<RwLock<AppConfig>>,
    state: &Arc<RwLock<StateMachine>>,
    event_tx: &mpsc::UnboundedSender<DaemonEvent>,
) -> Result<()> {
    let cfg = config.read();
    let sm = state.read();
    let should = sm.should_trigger_alarm(cfg.enabled, cfg.password_is_set(), cfg.skip_when_docked);
    if !should {
        tracing::info!(
            enabled = cfg.enabled,
            password_is_set = cfg.password_is_set(),
            skip_when_docked = cfg.skip_when_docked,
            is_docked = sm.is_docked,
            lid_closed = sm.lid_closed,
            state = ?sm.state,
            "lid-close did not trigger alarm"
        );
    }
    drop(sm);
    drop(cfg);

    if should {
        let _ = event_tx.send(DaemonEvent::StartAlarm);
    }
    Ok(())
}

async fn start_alarm(
    config: &Arc<RwLock<AppConfig>>,
    state: &Arc<RwLock<StateMachine>>,
    alarm: &alarm::SharedAlarm,
    runtime: &mut RuntimeHandles,
) -> Result<()> {
    if state.read().is_alarming() {
        return Ok(());
    }

    state.write().start_alarm();
    tracing::warn!("ALARM STARTED");

    let (path, should_override_volume, override_percent) = {
        let mut cfg = config.write();
        cfg.volume = alarm::ALARM_VOLUME;
        cfg.save().context("failed to save alarm volume")?;
        (
            cfg.resolve_sound_path(),
            cfg.override_system_volume,
            config::clamp_override_volume_percent(cfg.override_volume_percent),
        )
    };

    runtime.sleep_inhibitor = Some(SleepInhibitor::acquire()?);
    runtime.system_volume = Some(SystemVolumeGuard::prepare(
        should_override_volume.then_some(override_percent),
    )?);

    tracing::info!("alarm sound path: {}", path.display());
    alarm
        .lock()
        .start_loop(&path, alarm::ALARM_VOLUME)
        .context("failed to start alarm audio")?;

    if !runtime.uses_external_unlock() {
        if let Some(ui) = &runtime.unlock_ui {
            ui.show();
        }
    }
    runtime.last_external_unlock = runtime.uses_external_unlock();

    Ok(())
}

fn sync_unlock_ownership(state: &Arc<RwLock<StateMachine>>, runtime: &mut RuntimeHandles) {
    let external = runtime.uses_external_unlock();
    if external == runtime.last_external_unlock {
        return;
    }
    runtime.last_external_unlock = external;

    let Some(ui) = &runtime.unlock_ui else {
        return;
    };

    if external {
        ui.hide();
        return;
    }

    if state.read().is_alarming() {
        ui.show();
    }
}

async fn stop_alarm(
    _config: &Arc<RwLock<AppConfig>>,
    state: &Arc<RwLock<StateMachine>>,
    alarm: &alarm::SharedAlarm,
    runtime: &mut RuntimeHandles,
) -> Result<()> {
    if !state.read().is_alarming() {
        return Ok(());
    }

    alarm.lock().stop();
    runtime.sleep_inhibitor = None;
    runtime.system_volume = None;
    if let Some(ui) = &runtime.unlock_ui {
        ui.hide();
    }

    tracing::info!("alarm stopped");
    Ok(())
}

async fn poll_unlock_result(
    state: &Arc<RwLock<StateMachine>>,
    config: &Arc<RwLock<AppConfig>>,
    alarm: &alarm::SharedAlarm,
    runtime: &mut RuntimeHandles,
) -> Result<()> {
    let Some(ui) = &runtime.unlock_ui else {
        return Ok(());
    };

    if let Some(result) = ui.take_result() {
        if result == UnlockResult::Success {
            stop_alarm(config, state, alarm, runtime).await?;
            state.write().disarm_with_password();
            tracing::info!("alarm disarmed via password");
        }
    }
    Ok(())
}

fn pick_port() -> u16 {
    45123
}

fn init_logging() -> Result<()> {
    let log_path = AppConfig::log_file_path()?;
    if let Some(parent) = log_path.parent() {
        std::fs::create_dir_all(parent)?;
    }

    let file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)?;

    let file_layer = fmt::layer().with_writer(std::sync::Mutex::new(file));
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));

    // GUI-subsystem Windows builds have no console; skip stdout there.
    if cfg!(all(windows, not(debug_assertions))) {
        tracing_subscriber::registry()
            .with(filter)
            .with(file_layer)
            .init();
    } else {
        tracing_subscriber::registry()
            .with(filter)
            .with(file_layer)
            .with(fmt::layer().with_writer(std::io::stdout))
            .init();
    }

    Ok(())
}

#[allow(dead_code)]
fn write_pid_file() -> Result<()> {
    let path = AppConfig::pid_file_path()?;
    let mut file = std::fs::File::create(path)?;
    writeln!(file, "{}", std::process::id())?;
    Ok(())
}
