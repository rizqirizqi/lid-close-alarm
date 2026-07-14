use super::PlatformEvent;
use super::LidEvent;
use super::SleepInhibitor;
use anyhow::{Context, Result};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;
use zbus::zvariant::OwnedValue;
use zbus::Connection;

const UPOWER_DEST: &str = "org.freedesktop.UPower";
const UPOWER_PATH: &str = "/org/freedesktop/UPower";
const LOGIN1_DEST: &str = "org.freedesktop.login1";
const LOGIN1_PATH: &str = "/org/freedesktop/login1";

pub async fn current_lid_closed() -> Option<bool> {
    if let Ok(closed) = read_upower_lid_closed().await {
        return Some(closed);
    }
    if let Ok(closed) = read_login1_lid_closed().await {
        return Some(closed);
    }
    Some(read_acpi_lid_closed())
}

pub async fn current_is_docked() -> Option<bool> {
    if let Ok(docked) = read_login1_docked().await {
        return Some(docked);
    }
    if let Ok(docked) = read_upower_docked().await {
        return Some(docked);
    }
    Some(false)
}

fn current_is_docked_blocking() -> bool {
    if let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() {
        if let Ok(docked) = rt.block_on(read_login1_docked()) {
            return docked;
        }
        if let Ok(docked) = rt.block_on(read_upower_docked()) {
            return docked;
        }
    }
    false
}

pub fn spawn_lid_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let (inner_tx, inner_rx) = mpsc::channel();
        let dbus_tx = inner_tx.clone();
        let evdev_tx = inner_tx;
        thread::spawn(move || {
            if let Err(error) = run_upower_dbus_monitor(dbus_tx) {
                tracing::warn!("D-Bus lid monitor failed: {error:#}");
            }
        });

        thread::spawn(move || {
            if let Err(error) = run_evdev_monitor(evdev_tx) {
                tracing::debug!("evdev lid monitor unavailable: {error:#}");
            }
        });

        let mut last_closed = initial;
        loop {
            match inner_rx.recv_timeout(Duration::from_millis(500)) {
                Ok(closed) if closed != last_closed => {
                    last_closed = closed;
                    let event = if closed {
                        LidEvent::Closed
                    } else {
                        LidEvent::Opened
                    };
                    let _ = tx.send(PlatformEvent::Lid(event));
                }
                Ok(_) => {}
                Err(mpsc::RecvTimeoutError::Timeout) => {
                    let polled = read_acpi_lid_closed();
                    if polled != last_closed {
                        last_closed = polled;
                        let event = if polled {
                            LidEvent::Closed
                        } else {
                            LidEvent::Opened
                        };
                        let _ = tx.send(PlatformEvent::Lid(event));
                    }
                }
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    thread::sleep(Duration::from_millis(500));
                }
            }
        }
    });
}

pub fn spawn_docked_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let mut last = initial;
        loop {
            let docked = current_is_docked_blocking();
            if docked != last {
                last = docked;
                let _ = tx.send(PlatformEvent::Docked(docked));
            }
            thread::sleep(Duration::from_millis(1000));
        }
    });
}

fn run_upower_dbus_monitor(tx: mpsc::Sender<bool>) -> Result<()> {
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .context("failed to build tokio runtime for D-Bus")?;

    rt.block_on(async {
        let connection = Connection::system()
            .await
            .context("failed to connect to system D-Bus")?;

        let mut last = read_upower_lid_closed_on(&connection).await.unwrap_or(false);
        tx.send(last).ok();

        loop {
            tokio::time::sleep(Duration::from_millis(400)).await;
            let closed = match read_upower_lid_closed_on(&connection).await {
                Ok(v) => v,
                Err(_) => continue,
            };
            if closed != last {
                last = closed;
                tx.send(closed).ok();
            }
        }
    })
}

async fn read_upower_lid_closed() -> Result<bool> {
    let connection = Connection::system().await?;
    read_upower_lid_closed_on(&connection).await
}

async fn read_upower_lid_closed_on(connection: &Connection) -> Result<bool> {
    let reply = connection
        .call_method(
            Some(UPOWER_DEST),
            UPOWER_PATH,
            Some("org.freedesktop.DBus.Properties"),
            "Get",
            &("org.freedesktop.UPower", "LidIsClosed"),
        )
        .await?;
    let value: OwnedValue = reply.body().deserialize()?;
    let closed: bool = value.try_into().context("LidIsClosed is not bool")?;
    Ok(closed)
}

async fn read_upower_docked() -> Result<bool> {
    let connection = Connection::system().await?;
    let reply = connection
        .call_method(
            Some(UPOWER_DEST),
            UPOWER_PATH,
            Some("org.freedesktop.DBus.Properties"),
            "Get",
            &("org.freedesktop.UPower", "IsDocked"),
        )
        .await?;
    let value: OwnedValue = reply.body().deserialize()?;
    let docked: bool = value.try_into().context("IsDocked is not bool")?;
    Ok(docked)
}

async fn read_login1_lid_closed() -> Result<bool> {
    let connection = Connection::system().await?;
    let reply = connection
        .call_method(
            Some(LOGIN1_DEST),
            LOGIN1_PATH,
            Some("org.freedesktop.DBus.Properties"),
            "Get",
            &("org.freedesktop.login1.Manager", "LidClosed"),
        )
        .await?;
    let value: OwnedValue = reply.body().deserialize()?;
    let closed: bool = value.try_into().context("LidClosed is not bool")?;
    Ok(closed)
}

async fn read_login1_docked() -> Result<bool> {
    let connection = Connection::system().await?;
    let reply = connection
        .call_method(
            Some(LOGIN1_DEST),
            LOGIN1_PATH,
            Some("org.freedesktop.DBus.Properties"),
            "Get",
            &("org.freedesktop.login1.Manager", "Docked"),
        )
        .await?;
    let value: OwnedValue = reply.body().deserialize()?;
    let docked: bool = value.try_into().context("Docked is not bool")?;
    Ok(docked)
}

fn read_acpi_lid_closed() -> bool {
    if let Ok(entries) = std::fs::read_dir("/proc/acpi/button/lid") {
        for entry in entries.flatten() {
            let state_path = entry.path().join("state");
            if let Ok(content) = std::fs::read_to_string(state_path) {
                return content.to_lowercase().contains("closed");
            }
        }
    }

    if let Ok(entries) = std::fs::read_dir("/sys/class/input") {
        for entry in entries.flatten() {
            let name_path = entry.path().join("device/name");
            if let Ok(name) = std::fs::read_to_string(&name_path) {
                if name.trim().eq_ignore_ascii_case("Lid Switch") {
                    let state_path = entry.path().join("device/state");
                    if let Ok(state) = std::fs::read_to_string(state_path) {
                        return state.trim() == "0";
                    }
                }
            }
        }
    }

    false
}

fn run_evdev_monitor(tx: mpsc::Sender<bool>) -> Result<()> {
    use std::fs::File;
    use std::io::Read;

    const EV_SW: u16 = 0x05;
    const SW_LID: u16 = 0x00;

    for entry in std::fs::read_dir("/dev/input")? {
        let entry = entry?;
        let path = entry.path();
        if !path
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n.starts_with("event"))
        {
            continue;
        }

        let name_path = format!(
            "/sys/class/input/{}/device/name",
            path.file_name().unwrap().to_string_lossy()
        );
        let name = std::fs::read_to_string(&name_path).unwrap_or_default();
        if !name.to_lowercase().contains("lid") {
            continue;
        }

        let mut file = File::open(&path)?;
        let mut state = read_acpi_lid_closed();
        tx.send(state).ok();

        let mut buf = [0u8; 24];
        loop {
            match file.read(&mut buf) {
                Ok(0) => break,
                Ok(n) if n >= 24 => {
                    let event_type = u16::from_ne_bytes([buf[16], buf[17]]);
                    let code = u16::from_ne_bytes([buf[18], buf[19]]);
                    let value = i32::from_ne_bytes([buf[20], buf[21], buf[22], buf[23]]);
                    if event_type == EV_SW && code == SW_LID {
                        state = value != 0;
                        tx.send(state).ok();
                    }
                }
                Ok(_) => {}
                Err(_) => break,
            }
        }
    }

    anyhow::bail!("no lid evdev device found")
}

pub fn acquire_sleep_inhibitor() -> Result<SleepInhibitor> {
    let child = std::process::Command::new("systemd-inhibit")
        .args([
            "--what=sleep:idle",
            "--who=lid-close-alarm",
            "--why=Alarm active",
            "--mode=block",
            "sleep",
            "infinity",
        ])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .context("failed to spawn systemd-inhibit")?;

    Ok(SleepInhibitor {
        child: Some(child),
    })
}

pub fn release_sleep_inhibitor(inhibitor: &mut SleepInhibitor) {
    if let Some(mut child) = inhibitor.child.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
}
