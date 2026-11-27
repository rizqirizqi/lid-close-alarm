use eframe::egui;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnlockResult {
    Success,
}

enum UnlockCmd {
    Show,
    Hide,
    Quit,
}

pub struct UnlockUiController {
    cmd_tx: Sender<UnlockCmd>,
    active: Arc<AtomicBool>,
    result_rx: Arc<Mutex<Option<UnlockResult>>>,
    join_handle: Option<thread::JoinHandle<()>>,
}

impl UnlockUiController {
    pub fn new(verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::channel::<UnlockCmd>();
        let result_rx = Arc::new(Mutex::new(None));
        let shared_result_thread = Arc::clone(&result_rx);
        let active = Arc::new(AtomicBool::new(false));
        let active_thread = Arc::clone(&active);

        let join_handle = thread::spawn(move || {
            let (result_tx, result_rx_inner) = mpsc::channel::<UnlockResult>();
            let result_bridge = Arc::clone(&shared_result_thread);

            thread::spawn(move || {
                while let Ok(result) = result_rx_inner.recv() {
                    if let Ok(mut slot) = result_bridge.lock() {
                        *slot = Some(result);
                    }
                }
            });

            if let Err(error) =
                run_unlock_window(cmd_rx, result_tx.clone(), Arc::clone(&verify_fn), Arc::clone(&active_thread))
            {
                tracing::error!("unlock UI failed, trying fallback: {error:#}");
                run_fallback_unlock_loop(result_tx, verify_fn, active_thread);
            }
        });

        Self {
            cmd_tx,
            active,
            result_rx,
            join_handle: Some(join_handle),
        }
    }

    pub fn show(&self) {
        self.active.store(true, Ordering::SeqCst);
        let _ = self.cmd_tx.send(UnlockCmd::Show);
    }

    pub fn hide(&self) {
        self.active.store(false, Ordering::SeqCst);
        let _ = self.cmd_tx.send(UnlockCmd::Hide);
    }

    pub fn take_result(&self) -> Option<UnlockResult> {
        self.result_rx.lock().ok()?.take()
    }
}

impl Drop for UnlockUiController {
    fn drop(&mut self) {
        self.active.store(false, Ordering::SeqCst);
        let _ = self.cmd_tx.send(UnlockCmd::Quit);
        if let Some(handle) = self.join_handle.take() {
            let _ = handle.join();
        }
    }
}

struct UnlockState {
    password: String,
    error: Option<String>,
    shake_until: Option<Instant>,
    visible: bool,
}

fn run_unlock_window(
    cmd_rx: Receiver<UnlockCmd>,
    result_tx: Sender<UnlockResult>,
    verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>,
    active: Arc<AtomicBool>,
) -> eframe::Result<()> {
    let state = Arc::new(Mutex::new(UnlockState {
        password: String::new(),
        error: None,
        shake_until: None,
        visible: false,
    }));

    let state_ui = Arc::clone(&state);
    let verify_ui = Arc::clone(&verify_fn);
    let result_ui = result_tx.clone();
    let active_ui = Arc::clone(&active);

    let native_options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("Lid Close Alarm")
            .with_always_on_top()
            .with_decorations(false)
            .with_visible(false)
            .with_fullscreen(true),
        ..Default::default()
    };

    eframe::run_simple_native("Lid Close Alarm", native_options, move |ctx, _| {
        while let Ok(cmd) = cmd_rx.try_recv() {
            match cmd {
                UnlockCmd::Show => {
                    if let Ok(mut s) = state_ui.lock() {
                        s.visible = true;
                        s.password.clear();
                        s.error = None;
                    }
                    ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
                    ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(true));
                    ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
                }
                UnlockCmd::Hide => {
                    if let Ok(mut s) = state_ui.lock() {
                        s.visible = false;
                        s.password.clear();
                        s.error = None;
                    }
                    // Hide without closing — winit EventLoop cannot be recreated.
                    ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(false));
                    ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
                }
                UnlockCmd::Quit => {
                    if let Ok(mut s) = state_ui.lock() {
                        s.visible = false;
                    }
                    ctx.send_viewport_cmd(egui::ViewportCommand::Close);
                }
            }
        }

        let mut state = state_ui.lock().unwrap();
        if !state.visible || !active_ui.load(Ordering::SeqCst) {
            if state.visible {
                state.visible = false;
                state.password.clear();
                ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(false));
                ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
            }
            ctx.request_repaint_after(Duration::from_millis(200));
            return;
        }

        ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
        ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(true));

        egui::CentralPanel::default()
            .frame(egui::Frame::new().fill(egui::Color32::from_rgb(12, 12, 18)))
            .show(ctx, |ui| {
                ui.vertical_centered(|ui| {
                    ui.add_space(ui.available_height() * 0.22);

                    let shaking = state
                        .shake_until
                        .is_some_and(|until| Instant::now() < until);
                    let offset = if shaking {
                        ((Instant::now().elapsed().as_millis() / 40) % 2) as f32 * 10.0 - 5.0
                    } else {
                        0.0
                    };
                    ui.add_space(offset);

                    ui.heading(
                        egui::RichText::new("Lid Close Alarm")
                            .size(34.0)
                            .color(egui::Color32::WHITE),
                    );
                    ui.add_space(10.0);
                    ui.label(
                        egui::RichText::new("Enter your password to disarm")
                            .size(16.0)
                            .color(egui::Color32::GRAY),
                    );
                    ui.add_space(24.0);

                    let response = ui.add(
                        egui::TextEdit::singleline(&mut state.password)
                            .password(true)
                            .desired_width(340.0)
                            .hint_text("Password"),
                    );
                    response.request_focus();

                    let enter_pressed = ui.input(|i| i.key_pressed(egui::Key::Enter));
                    if enter_pressed && !state.password.is_empty() {
                        try_submit(&mut state, &verify_ui, &result_ui, ctx);
                    }

                    ui.add_space(14.0);
                    if ui
                        .add(egui::Button::new("Disarm").min_size(egui::vec2(340.0, 44.0)))
                        .clicked()
                    {
                        try_submit(&mut state, &verify_ui, &result_ui, ctx);
                    }

                    if let Some(error) = &state.error {
                        ui.add_space(10.0);
                        ui.colored_label(egui::Color32::from_rgb(255, 90, 90), error);
                    }
                });
            });

        ctx.request_repaint_after(Duration::from_millis(50));
    })?;

    Ok(())
}

fn run_fallback_unlock_loop(
    result_tx: Sender<UnlockResult>,
    verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>,
    active: Arc<AtomicBool>,
) {
    loop {
        if !active.load(Ordering::SeqCst) {
            thread::sleep(Duration::from_millis(200));
            continue;
        }

        let password = match read_password_fallback_prompt() {
            Some(password) => password,
            None => {
                thread::sleep(Duration::from_millis(500));
                continue;
            }
        };

        if !active.load(Ordering::SeqCst) {
            continue;
        }

        if verify_fn(&password) {
            let _ = result_tx.send(UnlockResult::Success);
            active.store(false, Ordering::SeqCst);
            // Keep the fallback thread alive for later alarms.
            continue;
        }

        tracing::warn!("incorrect password entered on fallback unlock prompt");
        thread::sleep(Duration::from_millis(300));
    }
}

fn read_password_fallback_prompt() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        // Prefer one dialog tool per attempt. Chaining zenity → kdialog stacked prompts.
        if which_command("zenity") {
            return read_zenity_password();
        }
        if which_command("kdialog") {
            return read_kdialog_password();
        }
        return None;
    }

    #[cfg(target_os = "macos")]
    {
        let script = r#"display dialog "Enter your password to disarm" default answer "" with hidden answer with title "Lid Close Alarm" buttons {"Cancel", "Disarm"} default button "Disarm""#;
        if let Ok(output) = Command::new("osascript")
            .args(["-e", script])
            .stdin(Stdio::null())
            .output()
        {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                if let Some(password) = text.split(':').nth(1) {
                    let password = password.trim().to_string();
                    if !password.is_empty() {
                        return Some(password);
                    }
                }
            }
        }
        return None;
    }

    #[cfg(target_os = "windows")]
    {
        None
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        None
    }
}

#[cfg(target_os = "linux")]
fn which_command(name: &str) -> bool {
    Command::new("sh")
        .args(["-c", &format!("command -v {name} >/dev/null 2>&1")])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "linux")]
fn read_zenity_password() -> Option<String> {
    let output = Command::new("zenity")
        .args([
            "--password",
            "--title=Lid Close Alarm",
            "--text=Enter your password to disarm",
        ])
        .stdin(Stdio::null())
        .output()
        .ok()?;

    if output.status.success() {
        let password = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !password.is_empty() {
            return Some(password);
        }
    }
    None
}

#[cfg(target_os = "linux")]
fn read_kdialog_password() -> Option<String> {
    let output = Command::new("kdialog")
        .args([
            "--password",
            "Enter your password to disarm",
            "--title",
            "Lid Close Alarm",
        ])
        .stdin(Stdio::null())
        .output()
        .ok()?;

    if output.status.success() {
        let password = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !password.is_empty() {
            return Some(password);
        }
    }
    None
}

fn try_submit(
    state: &mut UnlockState,
    verify_fn: &Arc<dyn Fn(&str) -> bool + Send + Sync>,
    result_tx: &Sender<UnlockResult>,
    ctx: &egui::Context,
) {
    if state.password.is_empty() {
        return;
    }

    if verify_fn(&state.password) {
        let _ = result_tx.send(UnlockResult::Success);
        state.visible = false;
        state.password.clear();
        state.error = None;
        ctx.send_viewport_cmd(egui::ViewportCommand::Fullscreen(false));
        ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
    } else {
        state.error = Some("Incorrect password".into());
        state.shake_until = Some(Instant::now() + Duration::from_millis(400));
        state.password.clear();
    }
}

pub fn spawn_unlock_ui(verify_fn: impl Fn(&str) -> bool + Send + Sync + 'static) -> UnlockUiController {
    UnlockUiController::new(Arc::new(verify_fn))
}
