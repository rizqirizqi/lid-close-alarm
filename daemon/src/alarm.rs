use anyhow::{Context, Result};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::Arc;

pub const ALARM_VOLUME: f32 = 1.0;

pub struct AlarmEngine {
    child: Option<Child>,
    test_child: Option<Child>,
}

impl AlarmEngine {
    pub fn new() -> Result<Self> {
        Ok(Self {
            child: None,
            test_child: None,
        })
    }

    pub fn start_loop(&mut self, sound_path: &Path, volume: f32) -> Result<()> {
        self.stop();
        if !sound_path.exists() {
            anyhow::bail!("alarm sound not found at {}", sound_path.display());
        }
        tracing::info!("starting alarm loop from {}", sound_path.display());
        let child = spawn_looping_playback(sound_path, volume)?;
        self.child = Some(child);
        Ok(())
    }

    pub fn play_test(&mut self, sound_path: &Path, volume: f32) -> Result<()> {
        self.stop_test();
        if !sound_path.exists() {
            anyhow::bail!("alarm sound not found at {}", sound_path.display());
        }
        tracing::info!("playing test alarm once from {}", sound_path.display());
        let child = spawn_once_playback(sound_path, volume)?;
        self.test_child = Some(child);
        Ok(())
    }

    pub fn stop(&mut self) {
        self.stop_test();
        if let Some(mut child) = self.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    fn stop_test(&mut self) {
        if let Some(mut child) = self.test_child.take() {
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

fn spawn_once_playback(sound_path: &Path, volume: f32) -> Result<Child> {
    let path = sound_path.to_string_lossy().to_string();
    let vol = volume.clamp(0.0, 1.0);

    #[cfg(target_os = "linux")]
    {
        // exec so the player replaces the shell; kill() stops the actual sound
        let script = format!(
            "exec paplay --volume={} '{}' 2>/dev/null || \
             exec pw-play --volume {} '{}' 2>/dev/null || \
             exec aplay '{}' 2>/dev/null || \
             exec ffplay -nodisp -autoexit -loglevel quiet '{}'",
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
            .context("failed to spawn test alarm playback");
    }

    #[cfg(target_os = "macos")]
    {
        return Command::new("afplay")
            .args(["-v", &vol.to_string(), &path])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("failed to spawn afplay test alarm");
    }

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            r#"$player = New-Object System.Media.SoundPlayer '{}'; $player.PlaySync()"#,
            path.replace('\'', "''")
        );
        return Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("failed to spawn PowerShell test alarm");
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = vol;
        anyhow::bail!("unsupported platform for alarm playback");
    }
}

pub type SharedAlarm = Arc<parking_lot::Mutex<AlarmEngine>>;

pub fn shared_alarm() -> Result<SharedAlarm> {
    Ok(Arc::new(parking_lot::Mutex::new(AlarmEngine::new()?)))
}
