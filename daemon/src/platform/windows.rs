use super::{PlatformEvent, LidEvent, SleepInhibitor};
use anyhow::{Context, Result};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;
use windows::Win32::Devices::Display::{
    GetDisplayConfigBufferSizes, QueryDisplayConfig, DISPLAYCONFIG_MODE_INFO,
    DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EMBEDDED,
    DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_LVDS,
    DISPLAYCONFIG_OUTPUT_TECHNOLOGY_UDI_EMBEDDED, DISPLAYCONFIG_PATH_INFO,
    DISPLAYCONFIG_VIDEO_OUTPUT_TECHNOLOGY, QDC_ONLY_ACTIVE_PATHS,
};
use windows::Win32::Foundation::{ERROR_SUCCESS, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    EnumDisplayDevicesW, DISPLAY_DEVICEW, DISPLAY_DEVICE_ACTIVE, DISPLAY_DEVICE_MIRRORING_DRIVER,
};
use windows::Win32::System::Power::{
    RegisterPowerSettingNotification, UnregisterPowerSettingNotification, HPOWERNOTIFY,
    SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    POWERBROADCAST_SETTING,
};
use windows::Win32::System::SystemServices::GUID_LIDSWITCH_STATE_CHANGE;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, PostQuitMessage,
    RegisterClassW, TranslateMessage, DEVICE_NOTIFY_WINDOW_HANDLE, MSG, PBT_POWERSETTINGCHANGE,
    WINDOW_EX_STYLE, WINDOW_STYLE, WM_DESTROY, WM_POWERBROADCAST, WNDCLASSW,
};

pub async fn current_lid_closed() -> Option<bool> {
    Some(false)
}

pub async fn current_is_docked() -> Option<bool> {
    Some(query_is_docked())
}

pub fn spawn_lid_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let (sync_tx, sync_rx) = mpsc::channel();
        thread::spawn(move || {
            if let Err(error) = run_power_message_loop(sync_tx) {
                tracing::error!("Windows lid monitor failed: {error:#}");
            }
        });

        let mut last_closed = initial;
        loop {
            if let Ok(closed) = sync_rx.recv() {
                if closed != last_closed {
                    last_closed = closed;
                    let event = if closed {
                        LidEvent::Closed
                    } else {
                        LidEvent::Opened
                    };
                    let _ = tx.send(PlatformEvent::Lid(event));
                }
            }
        }
    });
}

pub fn spawn_docked_monitor(tx: mpsc::Sender<PlatformEvent>, initial: bool) {
    thread::spawn(move || {
        let mut last = initial;
        loop {
            let docked = query_is_docked();
            if docked != last {
                last = docked;
                let _ = tx.send(PlatformEvent::Docked(docked));
            }
            thread::sleep(Duration::from_millis(1000));
        }
    });
}

fn query_is_docked() -> bool {
    match count_active_external_outputs() {
        Some(count) => count > 0,
        None => count_active_monitors_fallback() > 1,
    }
}

fn is_embedded_output(tech: DISPLAYCONFIG_VIDEO_OUTPUT_TECHNOLOGY) -> bool {
    matches!(
        tech,
        DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL
            | DISPLAYCONFIG_OUTPUT_TECHNOLOGY_LVDS
            | DISPLAYCONFIG_OUTPUT_TECHNOLOGY_DISPLAYPORT_EMBEDDED
            | DISPLAYCONFIG_OUTPUT_TECHNOLOGY_UDI_EMBEDDED
    )
}

fn count_active_external_outputs() -> Option<u32> {
    unsafe {
        let mut path_count = 0u32;
        let mut mode_count = 0u32;
        let size_status =
            GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut path_count, &mut mode_count);
        if size_status != ERROR_SUCCESS {
            return None;
        }

        let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); path_count as usize];
        let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); mode_count as usize];
        let query_status = QueryDisplayConfig(
            QDC_ONLY_ACTIVE_PATHS,
            &mut path_count,
            paths.as_mut_ptr(),
            &mut mode_count,
            modes.as_mut_ptr(),
            None,
        );
        if query_status != ERROR_SUCCESS {
            return None;
        }

        let mut external = 0u32;
        for path in paths.iter().take(path_count as usize) {
            if !path.targetInfo.targetAvailable.as_bool() {
                continue;
            }
            if !is_embedded_output(path.targetInfo.outputTechnology) {
                external += 1;
            }
        }
        Some(external)
    }
}

fn count_active_monitors_fallback() -> u32 {
    let mut adapter = DISPLAY_DEVICEW {
        cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32,
        ..Default::default()
    };
    let mut active_monitors = 0u32;
    let mut adapter_index = 0u32;

    loop {
        let ok = unsafe { EnumDisplayDevicesW(None, adapter_index, &mut adapter, Default::default()) };
        if !ok.as_bool() {
            break;
        }
        adapter_index += 1;

        if !adapter.StateFlags.contains(DISPLAY_DEVICE_ACTIVE)
            || adapter.StateFlags.contains(DISPLAY_DEVICE_MIRRORING_DRIVER)
        {
            continue;
        }

        let adapter_name = windows::core::PCWSTR(adapter.DeviceName.as_ptr());
        let mut monitor = DISPLAY_DEVICEW {
            cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32,
            ..Default::default()
        };
        let mut monitor_index = 0u32;
        loop {
            let monitor_ok = unsafe {
                EnumDisplayDevicesW(adapter_name, monitor_index, &mut monitor, Default::default())
            };
            if !monitor_ok.as_bool() {
                break;
            }
            monitor_index += 1;

            if monitor.StateFlags.contains(DISPLAY_DEVICE_ACTIVE)
                && !monitor.StateFlags.contains(DISPLAY_DEVICE_MIRRORING_DRIVER)
            {
                active_monitors += 1;
            }
        }
    }

    active_monitors
}

fn run_power_message_loop(tx: mpsc::Sender<bool>) -> Result<()> {
    unsafe {
        let class_name: Vec<u16> = "LidCloseAlarmHidden\0".encode_utf16().collect();
        let wc = WNDCLASSW {
            lpfnWndProc: Some(window_proc),
            lpszClassName: windows::core::PCWSTR(class_name.as_ptr()),
            ..Default::default()
        };
        if RegisterClassW(&wc) == 0 {
            anyhow::bail!("RegisterClassW failed");
        }

        let hwnd = CreateWindowExW(
            WINDOW_EX_STYLE::default(),
            windows::core::PCWSTR(class_name.as_ptr()),
            windows::core::PCWSTR(class_name.as_ptr()),
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND::default()),
            None,
            None,
            None,
        )?;

        let notify = RegisterPowerSettingNotification(
            hwnd.into(),
            &GUID_LIDSWITCH_STATE_CHANGE,
            DEVICE_NOTIFY_WINDOW_HANDLE,
        )
        .context("RegisterPowerSettingNotification failed")?;

        let state_ptr = Box::into_raw(Box::new(PowerWindowState { tx, notify }));
        windows::Win32::UI::WindowsAndMessaging::SetWindowLongPtrW(
            hwnd,
            windows::Win32::UI::WindowsAndMessaging::GWLP_USERDATA,
            state_ptr as isize,
        );

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        let _ = Box::from_raw(state_ptr);
    }

    Ok(())
}

struct PowerWindowState {
    tx: mpsc::Sender<bool>,
    notify: HPOWERNOTIFY,
}

unsafe extern "system" fn window_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_POWERBROADCAST => {
            if wparam.0 as u32 == PBT_POWERSETTINGCHANGE {
                let state = windows::Win32::UI::WindowsAndMessaging::GetWindowLongPtrW(
                    hwnd,
                    windows::Win32::UI::WindowsAndMessaging::GWLP_USERDATA,
                ) as *mut PowerWindowState;
                if !state.is_null() {
                    let setting = *(lparam.0 as *const POWERBROADCAST_SETTING);
                    if setting.PowerSetting == GUID_LIDSWITCH_STATE_CHANGE {
                        let closed = setting.Data[0] == 0;
                        let _ = unsafe { (*state).tx.send(closed) };
                    }
                }
            }
            LRESULT(1)
        }
        WM_DESTROY => {
            let state = windows::Win32::UI::WindowsAndMessaging::GetWindowLongPtrW(
                hwnd,
                windows::Win32::UI::WindowsAndMessaging::GWLP_USERDATA,
            ) as *mut PowerWindowState;
            if !state.is_null() {
                let _ = UnregisterPowerSettingNotification((*state).notify);
            }
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) },
    }
}

pub fn acquire_sleep_inhibitor() -> Result<SleepInhibitor> {
    unsafe {
        SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED);
    }
    Ok(SleepInhibitor { active: true })
}

pub fn release_sleep_inhibitor(inhibitor: &mut SleepInhibitor) {
    if inhibitor.active {
        unsafe {
            SetThreadExecutionState(ES_CONTINUOUS);
        }
        inhibitor.active = false;
    }
}
