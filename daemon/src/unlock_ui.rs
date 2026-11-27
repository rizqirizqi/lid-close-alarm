use std::io::Read;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnlockResult {
    Success,
}

enum UnlockCmd {
    Show,
    Hide,
    Quit,
}

struct PromptProcess {
    child: Child,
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
        let shared_result = Arc::clone(&result_rx);
        let active = Arc::new(AtomicBool::new(false));
        let active_thread = Arc::clone(&active);

        let join_handle = thread::spawn(move || {
            run_unlock_loop(cmd_rx, shared_result, verify_fn, active_thread);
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

fn run_unlock_loop(
    cmd_rx: Receiver<UnlockCmd>,
    result_rx: Arc<Mutex<Option<UnlockResult>>>,
    verify_fn: Arc<dyn Fn(&str) -> bool + Send + Sync>,
    active: Arc<AtomicBool>,
) {
    let mut prompt: Option<PromptProcess> = None;

    loop {
        while let Ok(cmd) = cmd_rx.try_recv() {
            match cmd {
                UnlockCmd::Show => active.store(true, Ordering::SeqCst),
                UnlockCmd::Hide | UnlockCmd::Quit => {
                    active.store(false, Ordering::SeqCst);
                    kill_prompt(&mut prompt);
                    if matches!(cmd, UnlockCmd::Quit) {
                        return;
                    }
                }
            }
        }

        if !active.load(Ordering::SeqCst) {
            kill_prompt(&mut prompt);
            thread::sleep(Duration::from_millis(200));
            continue;
        }

        if prompt.is_none() {
            prompt = spawn_password_prompt();
            if prompt.is_none() {
                thread::sleep(Duration::from_millis(400));
                continue;
            }
        }

        let finished = match prompt.as_mut().map(|p| p.child.try_wait()) {
            Some(Ok(Some(status))) => Some(status.success()),
            Some(Ok(None)) => {
                thread::sleep(Duration::from_millis(100));
                continue;
            }
            Some(Err(_)) => {
                kill_prompt(&mut prompt);
                thread::sleep(Duration::from_millis(300));
                continue;
            }
            None => continue,
        };

        let Some(success) = finished else {
            continue;
        };

        let password = take_prompt_password(&mut prompt);
        if !active.load(Ordering::SeqCst) {
            continue;
        }

        let Some(password) = password.filter(|_| success).filter(|value| !value.is_empty()) else {
            thread::sleep(Duration::from_millis(300));
            continue;
        };

        if verify_fn(&password) {
            if let Ok(mut slot) = result_rx.lock() {
                *slot = Some(UnlockResult::Success);
            }
            active.store(false, Ordering::SeqCst);
            continue;
        }

        tracing::warn!("incorrect password entered on unlock prompt");
        thread::sleep(Duration::from_millis(300));
    }
}

fn kill_prompt(prompt: &mut Option<PromptProcess>) {
    if let Some(mut process) = prompt.take() {
        let _ = process.child.kill();
        let _ = process.child.wait();
    }
}

fn take_prompt_password(prompt: &mut Option<PromptProcess>) -> Option<String> {
    let mut process = prompt.take()?;
    let mut stdout = process.child.stdout.take()?;
    let _ = process.child.wait();
    let mut buffer = String::new();
    stdout.read_to_string(&mut buffer).ok()?;

    #[cfg(target_os = "macos")]
    {
        let password = buffer.split(':').nth(1)?.trim().to_string();
        if password.is_empty() {
            return None;
        }
        return Some(password);
    }

    #[cfg(not(target_os = "macos"))]
    {
        let password = buffer.trim().to_string();
        if password.is_empty() {
            return None;
        }
        Some(password)
    }
}

fn spawn_password_prompt() -> Option<PromptProcess> {
    #[cfg(target_os = "linux")]
    {
        // One dialog tool only — never chain zenity → kdialog in the same attempt.
        if which_command("zenity") {
            let child = Command::new("zenity")
                .args([
                    "--password",
                    "--title=Lid Close Alarm",
                    "--text=Enter your password to disarm",
                ])
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
                .ok()?;
            return Some(PromptProcess { child });
        }
        if which_command("kdialog") {
            let child = Command::new("kdialog")
                .args([
                    "--password",
                    "Enter your password to disarm",
                    "--title",
                    "Lid Close Alarm",
                ])
                .stdin(Stdio::null())
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .spawn()
                .ok()?;
            return Some(PromptProcess { child });
        }
        tracing::warn!("no zenity/kdialog available for unlock prompt");
        return None;
    }

    #[cfg(target_os = "macos")]
    {
        let script = r#"display dialog "Enter your password to disarm" default answer "" with hidden answer with title "Lid Close Alarm" buttons {"Cancel", "Disarm"} default button "Disarm""#;
        let child = Command::new("osascript")
            .args(["-e", script])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        Some(PromptProcess { child })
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

pub fn spawn_unlock_ui(verify_fn: impl Fn(&str) -> bool + Send + Sync + 'static) -> UnlockUiController {
    UnlockUiController::new(Arc::new(verify_fn))
}
