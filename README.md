# Lid Close Alarm

Cross-platform laptop lid-close security alarm. When your lid closes, a looping alarm starts and continues until you enter your password. Opening the lid does **not** disarm the alarm.

## Architecture

Monorepo managed with [Turborepo](https://turbo.build/) and npm workspaces:

- **`daemon/`** (`@lid-close-alarm/daemon`) — Rust background process: lid detection, alarm audio, sleep inhibition, native fullscreen password UI, localhost IPC API
- **`app/`** (`@lid-close-alarm/app`) — Electron settings UI only (dashboard, password, sound, behavior, service install). No Electron for monitoring or alarm playback.

## Features

- Linux, Windows, and macOS support
- Password-gated disarm (Argon2id hash stored locally)
- Configurable: enable/disable, custom sound, skip when docked (default on). Alarm always plays at 100% volume.
- Platform lid detection:
  - **Linux:** D-Bus UPower polling, evdev `SW_LID`, ACPI sysfs fallback
  - **Windows:** `GUID_LIDSWITCH_STATE_CHANGE` power notifications
  - **macOS:** `AppleClamshellState` polling via `ioreg`
- Alarm audio via system players (`paplay`/`pw-play`/`aplay`/`afplay`/PowerShell)
- Install scripts for systemd user service, launchd, and Windows Task Scheduler

## Quick start (development)

From the **repository root**:

```bash
npm install
```

### Build everything

```bash
npm run build
```

This builds the Rust daemon, stages it into the Electron app, and compiles the UI.

### Run the settings app (development)

```bash
npm run dev
```

Do **not** run Vite alone (`npm run dev` inside `app/`) — use the root `npm run dev` so Electron starts with the `window.lidAlarm` bridge.

### Package installers

```bash
npm run package
```

Installers are written to `app/release/`.

### Other commands

| Command                | Description                                                 |
| ---------------------- | ----------------------------------------------------------- |
| `npm run build:daemon` | Build and stage only the Rust daemon                        |
| `npm run build:app`    | Build only the Electron app (daemon must already be staged) |
| `npm run test`         | Run daemon tests                                            |
| `npm run release`      | Alias for `npm run package`                                 |

### Manual daemon run (optional)

```bash
cd daemon
cargo run --release -- --foreground
```

Test without closing the lid:

```bash
cargo run --release -- --foreground --simulate-lid-close
```

On Linux you may need build dependencies:

```bash
# Debian/Ubuntu
sudo apt install build-essential pkg-config
```

## First-time setup

1. Start the daemon (manually or via Service tab)
2. Open **Security** and set a password (required before arming)
3. Open **Dashboard** and click **Arm**
4. Close the laptop lid — alarm loops until password is entered on the fullscreen unlock overlay

## Power settings (important)

If your OS suspends immediately when the lid closes, the alarm may stop before you hear it. While alarming, the daemon inhibits sleep, but aggressive power policies can still interfere.

Recommended lid-close actions:

| OS                | Setting                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Linux (GNOME/KDE) | Settings → Power → When lid closed → **Do nothing** (or suspend with delay)                                                  |
| Windows           | Control Panel → Power → Choose what closing lid does → **Do nothing** (on battery & plugged in)                              |
| macOS             | System Settings → Battery → Options → prevent sleep where possible; consider **Do nothing** for lid if available via `pmset` |

## Install background service

From the Electron app **Service** tab, click **Install Autostart Service**.

Manual install:

```bash
# Linux
bash install/linux/install.sh /path/to/lid-close-alarm-daemon

# macOS
bash install/macos/install.sh /path/to/lid-close-alarm-daemon

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File install/windows/install-task.ps1 C:\path\to\lid-close-alarm-daemon.exe
```

## Config & IPC

Config file locations:

| OS      | Path                                                        |
| ------- | ----------------------------------------------------------- |
| Linux   | `~/.config/lid-close-alarm/config.toml`                     |
| macOS   | `~/Library/Application Support/lid-close-alarm/config.toml` |
| Windows | `%APPDATA%\lid-close-alarm\config.toml`                     |

IPC API (localhost, Bearer token from config):

- `GET /status`
- `GET /config`
- `PUT /config`
- `POST /password`
- `POST /arm` / `POST /disarm`
- `POST /test-alarm`
- `POST /simulate-lid-close`

## Security note

This deters casual access when you leave your laptop open. It is **not** a hardened anti-theft system. A determined attacker with physical access or admin rights can stop the daemon or bypass the alarm.

## Troubleshooting

- **No lid events on Linux:** Check `busctl get-property org.freedesktop.UPower /org/freedesktop/UPower org.freedesktop.UPower LidIsClosed`. Ensure your session has D-Bus access to UPower.
- **Daemon won't start:** See `daemon.log` in the config directory.
- **No sound:** Install a player (`pulseaudio-utils` for `paplay`, `pipewire` for `pw-play`, or `alsa-utils` for `aplay` on Linux).
- **Unlock UI doesn't appear:** The daemon must be running in your graphical session (not only over SSH without display).

## License

MIT
