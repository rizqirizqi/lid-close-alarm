use super::{PlatformEvent, LidEvent, SleepInhibitor};
use anyhow::{Context, Result};
use std::process::{Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

pub async fn current_lid_closed() -> Option<bool> {
    Some(read_clamshell_state())
}

pub async fn current_is_docked() -> Option<bool> {
    Some(read_is_docked())
}

pub fn spawn_lid_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let mut last_closed = initial;
        loop {
            let closed = read_clamshell_state();
            if closed != last_closed {
                last_closed = closed;
                let event = if closed {
                    LidEvent::Closed
                } else {
                    LidEvent::Opened
                };
                let _ = tx.send(PlatformEvent::Lid(event));
            }
            thread::sleep(Duration::from_millis(300));
        }
    });
}

pub fn spawn_docked_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let mut last = initial;
        loop {
            let docked = read_is_docked();
            if docked != last {
                last = docked;
                let _ = tx.send(PlatformEvent::Docked(docked));
            }
            thread::sleep(Duration::from_millis(1000));
        }
    });
}

fn read_clamshell_state() -> bool {
    let output = Command::new("ioreg")
        .args(["-r", "-n", "IOPMrootDomain", "-k", "AppleClamshellState"])
        .output();

    match output {
        Ok(out) if out.status.success() => {
            let text = String::from_utf8_lossy(&out.stdout);
            text.contains("\"AppleClamshellState\"=Yes")
        }
        _ => false,
    }
}

fn read_is_docked() -> bool {
    let clamshell = read_clamshell_state();
    if !clamshell {
        return false;
    }

    let output = Command::new("system_profiler")
        .args(["SPDisplaysDataType"])
        .output();

    match output {
        Ok(out) if out.status.success() => {
            let text = String::from_utf8_lossy(&out.stdout);
            text.lines()
                .any(|line| line.contains("Display Type") && !line.contains("Built-in"))
        }
        _ => false,
    }
}

pub fn acquire_sleep_inhibitor() -> Result<SleepInhibitor> {
    let child = Command::new("caffeinate")
        .arg("-i")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .context("failed to spawn caffeinate for sleep inhibition")?;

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
