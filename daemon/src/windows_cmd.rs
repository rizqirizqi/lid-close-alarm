//! Helpers for launching Windows child processes without stealing foreground focus.

use std::process::{Command, Stdio};

/// CREATE_NO_WINDOW — keeps PowerShell/console hosts from flashing and grabbing focus.
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// PowerShell process that never shows a console window.
///
/// Volume-hold during alarm polls this often; a visible console steals focus from the
/// Electron unlock overlay and makes the password field focus-blur repeatedly.
pub fn hidden_powershell() -> Command {
    use std::os::windows::process::CommandExt;

    let mut cmd = Command::new("powershell");
    cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden"]);
    cmd.stdin(Stdio::null());
    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::null());
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}
