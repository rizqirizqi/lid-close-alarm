use anyhow::Result;
use std::process::Command;
use std::time::{Duration, Instant};
use tracing::warn;

const ENFORCE_INTERVAL: Duration = Duration::from_millis(250);

pub struct SystemVolumeGuard {
    previous_volume: Option<u8>,
    previous_muted: Option<bool>,
    hold_volume: Option<u8>,
    last_enforce_at: Instant,
}

impl SystemVolumeGuard {
    /// Always unmutes first. When `override_percent` is set, also forces that volume level.
    /// While the guard is alive, [`Self::enforce`] keeps mute/volume locked for the alarm.
    pub fn prepare(override_percent: Option<u8>) -> Result<Self> {
        let previous_volume = read_system_volume();
        let previous_muted = read_system_muted();
        let mut hold_volume = None;
        let mut did_override_volume = false;

        if previous_muted == Some(true) {
            tracing::info!("system audio is muted; unmuting for alarm");
        }

        if !set_system_muted(false) {
            warn!("failed to unmute system audio");
        }

        if let Some(percent) = override_percent {
            let target = percent.clamp(1, 100);
            hold_volume = Some(target);
            if let Some(level) = previous_volume {
                tracing::info!("saving system volume at {level}%");
            } else {
                warn!("could not read current system volume; will still try to set {target}%");
            }

            if !set_system_volume(target) {
                warn!("failed to set system volume to {target}%");
            } else {
                tracing::info!("system volume set to {target}%");
                did_override_volume = true;
            }
        }

        Ok(Self {
            previous_volume: if did_override_volume {
                previous_volume
            } else {
                None
            },
            previous_muted,
            hold_volume,
            last_enforce_at: Instant::now(),
        })
    }

    /// Re-apply unmute (and optional volume hold) if the user changes them during an alarm.
    pub fn enforce(&mut self) {
        if self.last_enforce_at.elapsed() < ENFORCE_INTERVAL {
            return;
        }
        self.last_enforce_at = Instant::now();

        if read_system_muted() == Some(true) {
            tracing::info!("system audio was muted during alarm; unmuting");
            if !set_system_muted(false) {
                warn!("failed to unmute system audio during alarm");
            }
        }

        let Some(target) = self.hold_volume else {
            return;
        };

        match read_system_volume() {
            Some(level) if level == target => {}
            current => {
                if let Some(level) = current {
                    tracing::info!(
                        "system volume changed to {level}% during alarm; restoring {target}%"
                    );
                } else {
                    tracing::info!("system volume drifted during alarm; restoring {target}%");
                }
                if !set_system_volume(target) {
                    warn!("failed to restore alarm volume to {target}%");
                }
            }
        }
    }

    pub fn restore(&mut self) {
        self.hold_volume = None;

        if let Some(level) = self.previous_volume.take() {
            if set_system_volume(level) {
                tracing::info!("restored system volume to {level}%");
            } else {
                warn!("failed to restore system volume to {level}%");
            }
        }

        if let Some(muted) = self.previous_muted.take() {
            if set_system_muted(muted) {
                tracing::info!("restored system mute state: muted={muted}");
            } else {
                warn!("failed to restore system mute state: muted={muted}");
            }
        }
    }
}

impl Drop for SystemVolumeGuard {
    fn drop(&mut self) {
        self.restore();
    }
}

fn read_system_volume() -> Option<u8> {
    #[cfg(target_os = "linux")]
    {
        return linux_read_volume();
    }
    #[cfg(target_os = "macos")]
    {
        return macos_read_volume();
    }
    #[cfg(target_os = "windows")]
    {
        return windows_read_volume();
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        None
    }
}

fn set_system_volume(percent: u8) -> bool {
    let percent = percent.min(100);

    #[cfg(target_os = "linux")]
    {
        return linux_set_volume(percent);
    }
    #[cfg(target_os = "macos")]
    {
        return macos_set_volume(percent);
    }
    #[cfg(target_os = "windows")]
    {
        return windows_set_volume(percent);
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = percent;
        false
    }
}

fn read_system_muted() -> Option<bool> {
    #[cfg(target_os = "linux")]
    {
        return linux_read_muted();
    }
    #[cfg(target_os = "macos")]
    {
        return macos_read_muted();
    }
    #[cfg(target_os = "windows")]
    {
        return windows_read_muted();
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        None
    }
}

fn set_system_muted(muted: bool) -> bool {
    #[cfg(target_os = "linux")]
    {
        return linux_set_muted(muted);
    }
    #[cfg(target_os = "macos")]
    {
        return macos_set_muted(muted);
    }
    #[cfg(target_os = "windows")]
    {
        return windows_set_muted(muted);
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = muted;
        false
    }
}

#[cfg(target_os = "linux")]
fn linux_read_volume() -> Option<u8> {
    if let Ok(output) = Command::new("wpctl")
        .args(["get-volume", "@DEFAULT_AUDIO_SINK@"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            if let Some(token) = text.split("Volume:").nth(1) {
                let value = token.trim().split_whitespace().next()?;
                if let Ok(ratio) = value.trim_end_matches('%').parse::<f32>() {
                    if value.contains('%') {
                        return Some(ratio.round() as u8);
                    }
                    return Some((ratio * 100.0).round() as u8);
                }
            }
        }
    }

    if let Ok(output) = Command::new("pactl")
        .args(["get-sink-volume", "@DEFAULT_SINK@"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            for token in text.split_whitespace() {
                if token.ends_with('%') {
                    if let Ok(percent) = token.trim_end_matches('%').parse::<u8>() {
                        return Some(percent);
                    }
                }
            }
        }
    }

    if let Ok(output) = Command::new("amixer")
        .args(["-D", "pulse", "get", "Master"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            for token in text.split_whitespace() {
                if token.ends_with('%') {
                    if let Ok(percent) = token.trim_end_matches('%').parse::<u8>() {
                        return Some(percent);
                    }
                }
            }
        }
    }

    None
}

#[cfg(target_os = "linux")]
fn linux_set_volume(percent: u8) -> bool {
    let pct = format!("{percent}%");

    if Command::new("wpctl")
        .args(["set-volume", "@DEFAULT_AUDIO_SINK@", &pct])
        .status()
        .is_ok_and(|status| status.success())
    {
        return true;
    }

    if Command::new("pactl")
        .args(["set-sink-volume", "@DEFAULT_SINK@", &pct])
        .status()
        .is_ok_and(|status| status.success())
    {
        return true;
    }

    Command::new("amixer")
        .args(["-D", "pulse", "sset", "Master", &pct])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "linux")]
fn linux_read_muted() -> Option<bool> {
    if let Ok(output) = Command::new("wpctl")
        .args(["get-volume", "@DEFAULT_AUDIO_SINK@"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout).to_lowercase();
            return Some(text.contains("[muted]"));
        }
    }

    if let Ok(output) = Command::new("pactl")
        .args(["get-sink-mute", "@DEFAULT_SINK@"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout).to_lowercase();
            if text.contains("yes") {
                return Some(true);
            }
            if text.contains("no") {
                return Some(false);
            }
        }
    }

    if let Ok(output) = Command::new("amixer")
        .args(["-D", "pulse", "get", "Master"])
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout).to_lowercase();
            if text.contains("[off]") {
                return Some(true);
            }
            if text.contains("[on]") {
                return Some(false);
            }
        }
    }

    None
}

#[cfg(target_os = "linux")]
fn linux_set_muted(muted: bool) -> bool {
    let mute_arg = if muted { "1" } else { "0" };

    if Command::new("wpctl")
        .args(["set-mute", "@DEFAULT_AUDIO_SINK@", mute_arg])
        .status()
        .is_ok_and(|status| status.success())
    {
        return true;
    }

    let pactl_arg = if muted { "1" } else { "0" };
    if Command::new("pactl")
        .args(["set-sink-mute", "@DEFAULT_SINK@", pactl_arg])
        .status()
        .is_ok_and(|status| status.success())
    {
        return true;
    }

    let amixer_arg = if muted { "mute" } else { "unmute" };
    Command::new("amixer")
        .args(["-D", "pulse", "sset", "Master", amixer_arg])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "macos")]
fn macos_read_volume() -> Option<u8> {
    let output = Command::new("osascript")
        .args(["-e", "output volume of (get volume settings)"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    String::from_utf8_lossy(&output.stdout)
        .trim()
        .parse::<u8>()
        .ok()
}

#[cfg(target_os = "macos")]
fn macos_set_volume(percent: u8) -> bool {
    let script = format!("set volume output volume {percent}");
    Command::new("osascript")
        .args(["-e", &script])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "macos")]
fn macos_read_muted() -> Option<bool> {
    let output = Command::new("osascript")
        .args(["-e", "output muted of (get volume settings)"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    match String::from_utf8_lossy(&output.stdout).trim() {
        "true" => Some(true),
        "false" => Some(false),
        _ => None,
    }
}

#[cfg(target_os = "macos")]
fn macos_set_muted(muted: bool) -> bool {
    let script = format!("set volume output muted {muted}");
    Command::new("osascript")
        .args(["-e", &script])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "windows")]
const WINDOWS_VOLUME_SCRIPT: &str = r#"
Add-Type @"
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class MMDeviceEnumeratorComObject { }
[Guid("A95664D2-9614-4D35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
    int NotImpl1();
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
    int RegisterControlChangeNotify(IntPtr pNotify);
    int UnregisterControlChangeNotify(IntPtr pNotify);
    int GetChannelCount(out uint pnChannelCount);
    int SetMasterVolumeLevel(float fLevelDB, System.Guid pguidEventContext);
    int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
    int GetMasterVolumeLevel(out float pfLevelDB);
    int GetMasterVolumeLevelScalar(out float pfLevel);
    int SetChannelVolumeLevel(uint nChannel, float fLevelDB, System.Guid pguidEventContext);
    int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, System.Guid pguidEventContext);
    int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
    int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext);
    int GetMute(out bool pbMute);
}
public static class AudioVolume {
    static Guid IID_IAudioEndpointVolume = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
    static IAudioEndpointVolume GetVolumeControl() {
        var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
        IMMDevice device;
        Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
        object obj;
        Guid iid = IID_IAudioEndpointVolume;
        Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out obj));
        return (IAudioEndpointVolume)obj;
    }
    public static int GetPercent() {
        float level;
        Marshal.ThrowExceptionForHR(GetVolumeControl().GetMasterVolumeLevelScalar(out level));
        return (int)Math.Round(level * 100f);
    }
    public static void SetPercent(int percent) {
        float level = Math.Max(0f, Math.Min(1f, percent / 100f));
        Guid guid = Guid.Empty;
        Marshal.ThrowExceptionForHR(GetVolumeControl().SetMasterVolumeLevelScalar(level, guid));
    }
    public static bool GetMuted() {
        bool muted;
        Marshal.ThrowExceptionForHR(GetVolumeControl().GetMute(out muted));
        return muted;
    }
    public static void SetMuted(bool muted) {
        Guid guid = Guid.Empty;
        Marshal.ThrowExceptionForHR(GetVolumeControl().SetMute(muted, guid));
    }
}
"@ -ErrorAction Stop
"#;

#[cfg(target_os = "windows")]
fn windows_read_volume() -> Option<u8> {
    let script = format!(
        "{WINDOWS_VOLUME_SCRIPT}\n[AudioVolume]::GetPercent()"
    );
    let output = Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    String::from_utf8_lossy(&output.stdout)
        .trim()
        .parse::<u8>()
        .ok()
}

#[cfg(target_os = "windows")]
fn windows_set_volume(percent: u8) -> bool {
    let script = format!(
        "{WINDOWS_VOLUME_SCRIPT}\n[AudioVolume]::SetPercent({percent})"
    );
    Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .status()
        .is_ok_and(|status| status.success())
}

#[cfg(target_os = "windows")]
fn windows_read_muted() -> Option<bool> {
    let script = format!("{WINDOWS_VOLUME_SCRIPT}\n[AudioVolume]::GetMuted()");
    let output = Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    match String::from_utf8_lossy(&output.stdout).trim() {
        "True" | "true" => Some(true),
        "False" | "false" => Some(false),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
fn windows_set_muted(muted: bool) -> bool {
    let muted_literal = if muted { "$true" } else { "$false" };
    let script = format!(
        "{WINDOWS_VOLUME_SCRIPT}\n[AudioVolume]::SetMuted({muted_literal})"
    );
    Command::new("powershell")
        .args(["-NoProfile", "-Command", &script])
        .status()
        .is_ok_and(|status| status.success())
}
