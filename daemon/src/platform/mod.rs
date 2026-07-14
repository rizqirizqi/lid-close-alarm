use anyhow::Result;
use std::sync::mpsc;
use std::thread;
use tokio::sync::mpsc as async_mpsc;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LidEvent {
    Opened,
    Closed,
}

#[derive(Debug)]
pub enum PlatformEvent {
    Lid(LidEvent),
    Docked(bool),
}

pub struct PlatformMonitor {
    event_rx: async_mpsc::UnboundedReceiver<PlatformEvent>,
    initial_lid_closed: bool,
    initial_docked: bool,
}

impl PlatformMonitor {
    pub async fn start() -> Result<Self> {
        let (async_tx, event_rx) = async_mpsc::unbounded_channel();
        let (sync_tx, sync_rx) = mpsc::channel();

        let initial_lid_closed = platform_impl::current_lid_closed().await.unwrap_or(false);
        let initial_docked = platform_impl::current_is_docked().await.unwrap_or(false);

        platform_impl::spawn_lid_monitor(sync_tx.clone(), initial_lid_closed);
        platform_impl::spawn_docked_monitor(sync_tx, initial_docked);

        thread::spawn(move || {
            while let Ok(event) = sync_rx.recv() {
                let _ = async_tx.send(event);
            }
        });

        Ok(Self {
            event_rx,
            initial_lid_closed,
            initial_docked,
        })
    }

    pub fn initial_lid_closed(&self) -> bool {
        self.initial_lid_closed
    }

    pub fn initial_docked(&self) -> bool {
        self.initial_docked
    }

    pub async fn recv(&mut self) -> Option<PlatformEvent> {
        self.event_rx.recv().await
    }
}

#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod platform_impl;

#[cfg(target_os = "windows")]
#[path = "windows.rs"]
mod platform_impl;

#[cfg(target_os = "macos")]
#[path = "macos.rs"]
mod platform_impl;

#[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
mod platform_impl {
    use super::*;

    pub async fn current_lid_closed() -> Option<bool> {
        None
    }

    pub async fn current_is_docked() -> Option<bool> {
        Some(false)
    }

    pub fn spawn_lid_monitor(_tx: mpsc::Sender<PlatformEvent>, _initial: bool) {}

    pub fn spawn_docked_monitor(_tx: mpsc::Sender<PlatformEvent>, _initial: bool) {}

    pub fn acquire_sleep_inhibitor() -> Result<SleepInhibitor> {
        Ok(SleepInhibitor {})
    }

    pub fn release_sleep_inhibitor(_inhibitor: &mut SleepInhibitor) {}
}

pub struct SleepInhibitor {
    #[cfg(any(target_os = "linux", target_os = "macos"))]
    child: Option<std::process::Child>,
    #[cfg(target_os = "windows")]
    active: bool,
    #[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "macos")))]
    _private: (),
}

impl SleepInhibitor {
    pub fn acquire() -> Result<Self> {
        platform_impl::acquire_sleep_inhibitor()
    }

    pub fn release(&mut self) {
        platform_impl::release_sleep_inhibitor(self);
    }
}

impl Drop for SleepInhibitor {
    fn drop(&mut self) {
        self.release();
    }
}
