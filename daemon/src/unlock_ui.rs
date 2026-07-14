use eframe::egui;
use std::process::{Command, Stdio};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnlockResult {
    Success,
}

pub struct UnlockUiController {
    cmd_tx: Sender<bool>,
    result_rx: Arc<Mutex<Option<UnlockResult>>>,
    join_handle: Option<thread::JoinHandle<()>>,
}

impl UnlockUiController {
    pub fn new(verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>) -> Self {
        let (cmd_tx, cmd_rx) = mpsc::channel::<bool>();
        let result_rx = Arc::new(Mutex::new(None));
        let shared_result_thread = Arc::clone(&result_rx);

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

            if let Err(error) = run_unlock_window(cmd_rx, result_tx.clone(), Arc::clone(&verify_fn)) {
                tracing::error!("unlock UI failed, trying fallback: {error:#}");
                run_fallback_unlock_loop(result_tx, verify_fn);
            }
        });

        Self {
            cmd_tx,
            result_rx,
            join_handle: Some(join_handle),
        }
    }

    pub fn show(&self) {
        let _ = self.cmd_tx.send(true);
    }

    pub fn hide(&self) {
        let _ = self.cmd_tx.send(false);
    }

    pub fn take_result(&self) -> Option<UnlockResult> {
        self.result_rx.lock().ok()?.take()
    }
}

impl Drop for UnlockUiController {
    fn drop(&mut self) {
        let _ = self.cmd_tx.send(false);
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
    cmd_rx: Receiver<bool>,
    result_tx: Sender<UnlockResult>,
    verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>,
) -> eframe::Result<()> {
    let state = Arc::new(Mutex::new(UnlockState {
        password: String::new(),
        error: None,
        shake_until: None,
        visible: true,
    }));

    let state_ui = Arc::clone(&state);
    let verify_ui = Arc::clone(&verify_fn);
    let result_ui = result_tx.clone();

    let native_options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("Lid Close Alarm")
            .with_always_on_top()
            .with_decorations(false)
            .with_fullscreen(true),
        ..Default::default()
    };

    eframe::run_simple_native("Lid Close Alarm", native_options, move |ctx, _| {
        while let Ok(visible) = cmd_rx.try_recv() {
            if let Ok(mut s) = state_ui.lock() {
                s.visible = visible;
                if !visible {
                    s.password.clear();
                }
            }
            if !visible {
                ctx.send_viewport_cmd(egui::ViewportCommand::Close);
            }
        }

        let mut state = state_ui.lock().unwrap();
        if !state.visible {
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

                    let enter_pressed = ui.input(|i| i.key_pressed(egui::Key::Enter));
                    if response.lost_focus() && enter_pressed {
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

        if ctx.input(|i| i.key_pressed(egui::Key::Enter)) && !state.password.is_empty() {
            try_submit(&mut state, &verify_ui, &result_ui, ctx);
        }

        ctx.request_repaint_after(Duration::from_millis(50));
    })?;

    Ok(())
}

fn run_fallback_unlock_loop(
    result_tx: Sender<UnlockResult>,
    verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>,
) {
    loop {
        let password = match read_password_fallback_prompt() {
            Some(password) => password,
            None => {
                thread::sleep(Duration::from_millis(500));
                continue;
            }
        };

        if verify_fn(&password) {
            let _ = result_tx.send(UnlockResult::Success);
            return;
        }

        tracing::warn!("incorrect password entered on fallback unlock prompt");
        thread::sleep(Duration::from_millis(300));
    }
}

fn read_password_fallback_prompt() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        if let Ok(output) = Command::new("zenity")
            .args([
                "--password",
                "--title=Lid Close Alarm",
                "--text=Enter your password to disarm",
            ])
            .stdin(Stdio::null())
            .output()
        {
            if output.status.success() {
                let password = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !password.is_empty() {
                    return Some(password);
                }
            }
            if output.status.code() == Some(1) {
                return None;
            }
        }

        if let Ok(output) = Command::new("kdialog")
            .args(["--password", "Enter your password to disarm", "--title", "Lid Close Alarm"])
            .stdin(Stdio::null())
            .output()
        {
            if output.status.success() {
                let password = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !password.is_empty() {
                    return Some(password);
                }
            }
        }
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
    }

    #[cfg(target_os = "windows")]
    {
        let _ = ();
    }

    None
}

fn try_submit(
    state: &mut UnlockState,
    verify_fn: &Arc<dyn Fn(&str) -> bool + Send + Sync>,
    result_tx: &Sender<UnlockResult>,
    ctx: &egui::Context,
) {
    if verify_fn(&state.password) {
        let _ = result_tx.send(UnlockResult::Success);
        state.visible = false;
        state.password.clear();
        ctx.send_viewport_cmd(egui::ViewportCommand::Close);
    } else {
        state.error = Some("Incorrect password".into());
        state.shake_until = Some(Instant::now() + Duration::from_millis(400));
        state.password.clear();
    }
}

pub fn spawn_unlock_ui(verify_fn: impl Fn(&str) -> bool + Send + Sync + 'static) -> UnlockUiController {
    UnlockUiController::new(Arc::new(verify_fn))
}
