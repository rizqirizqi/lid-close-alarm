use anyhow::{Context, Result};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

pub const ALARM_VOLUME: f32 = 1.0;

pub struct AlarmEngine {
    child: Option<Child>,
}

impl AlarmEngine {
    pub fn new() -> Result<Self> {
        Ok(Self { child: None })
    }

    pub fn start_loop(&mut self, sound_path: &Path, volume: f32) -> Result<()> {
        self.stop();
        let child = spawn_looping_playback(sound_path, volume)?;
        self.child = Some(child);
        Ok(())
    }

    pub fn play_test(&self, sound_path: &Path, volume: f32) -> Result<()> {
        let path = sound_path.to_path_buf();
        thread::spawn(move || {
            if let Err(error) = play_once_for(&path, volume, Duration::from_secs(3)) {
                tracing::error!("test alarm failed: {error:#}");
            }
        });
        Ok(())
    }

    pub fn stop(&mut self) {
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn spawn_looping_playback(sound_path: &Path, volume: f32) -> Result<Child> {
    let path = sound_path.to_string_lossy().to_string();
    let vol = volume.clamp(0.0, 1.0);

    #[cfg(target_os = "linux")]
    {
        let script = format!(
            "while true; do \
                paplay --volume={} '{}' 2>/dev/null || \
                pw-play --volume {} '{}' 2>/dev/null || \
                aplay '{}' 2>/dev/null || \
                ffplay -nodisp -autoexit -loglevel quiet '{}' 2>/dev/null || \
                sleep 1; \
            done",
            (vol * 65536.0) as u32,
            path,
            vol,
            path,
            path,
            path
        );
        return Command::new("sh")
            .args(["-c", &script])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("failed to spawn alarm playback process");
    }

    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "while true; do afplay -v {} '{}'; done",
            vol, path
        );
        return Command::new("sh")
            .args(["-c", &script])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("failed to spawn afplay alarm loop");
    }

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            r#"$player = New-Object System.Media.SoundPlayer '{}'; \
while ($true) {{ $player.PlaySync() }}"#,
            path.replace('\'', "''")
        );
        return Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("failed to spawn PowerShell alarm loop");
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = vol;
        anyhow::bail!("unsupported platform for alarm playback");
    }
}

fn play_once_for(sound_path: &Path, volume: f32, duration: Duration) -> Result<()> {
    let mut child = spawn_looping_playback(sound_path, volume)?;
    thread::sleep(duration);
    let _ = child.kill();
    let _ = child.wait();
    Ok(())
}

pub type SharedAlarm = Arc<parking_lot::Mutex<AlarmEngine>>;

pub fn shared_alarm() -> Result<SharedAlarm> {
    Ok(Arc::new(parking_lot::Mutex::new(AlarmEngine::new()?)))
}
