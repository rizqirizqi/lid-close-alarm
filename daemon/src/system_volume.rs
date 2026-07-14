use anyhow::Result;
use std::process::Command;
use tracing::warn;

pub struct SystemVolumeGuard {
    previous: Option<u8>,
}

impl SystemVolumeGuard {
    pub fn maximize() -> Result<Self> {
        let previous = read_system_volume();
        if let Some(level) = previous {
            tracing::info!("saving system volume at {level}%");
        } else {
            warn!("could not read current system volume; will still try to set 100%");
        }

        if !set_system_volume(100) {
            warn!("failed to set system volume to 100%");
        } else {
            tracing::info!("system volume set to 100%");
        }

        Ok(Self { previous })
    }

    pub fn restore(&mut self) {
        let Some(level) = self.previous.take() else {
            return;
        };

        if set_system_volume(level) {
            tracing::info!("restored system volume to {level}%");
        } else {
            warn!("failed to restore system volume to {level}%");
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
    int NotImpl1(); int NotImpl2(); int NotImpl3(); int NotImpl4();
    int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
    int GetMasterVolumeLevelScalar(out float pfLevel);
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
