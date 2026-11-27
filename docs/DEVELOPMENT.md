# Development

Monorepo managed with [Turborepo](https://turbo.build/) and npm workspaces:

- **`daemon/`** (`@lid-close-alarm/daemon`) — Rust background process: lid detection, alarm audio, sleep inhibition, native fullscreen password UI, localhost IPC API
- **`app/`** (`@lid-close-alarm/app`) — Electron settings UI only (dashboard, password, behavior, service install). No Electron for monitoring or alarm playback.

## Quick start

From the **repository root**:

```bash
npm install
npm run build
npm run dev
```

Do **not** run Vite alone (`npm run dev` inside `app/`) — use the root `npm run dev` so Electron starts with the `window.lidAlarm` bridge.

### Package installers

```bash
npm run package
./scripts/prepare-official-builds.sh
```

Installers are written to `app/release/` and staged under `release-artifacts/<version>/`.  
Full release process: [RELEASE.md](./RELEASE.md).

### Commands

| Command                | Description                                                 |
| ---------------------- | ----------------------------------------------------------- |
| `npm run build`        | Build daemon + app                                          |
| `npm run build:daemon` | Build and stage only the Rust daemon                        |
| `npm run build:app`    | Build only the Electron app (daemon must already be staged) |
| `npm run test`         | Run daemon tests                                            |
| `npm run package`      | Package installers                                          |
| `npm run release`      | Alias for `npm run package`                                 |

### Manual daemon run

```bash
cd daemon
cargo run --release -- --foreground
```

Test without closing the lid:

```bash
cargo run --release -- --foreground --simulate-lid-close
```

On Linux you may need:

```bash
# Debian/Ubuntu
sudo apt install build-essential pkg-config
```

## Lid detection

- **Linux:** D-Bus UPower polling, evdev `SW_LID`, ACPI sysfs fallback
- **Windows:** `GUID_LIDSWITCH_STATE_CHANGE` power notifications
- **macOS:** `AppleClamshellState` polling via `ioreg`

Alarm audio uses system players (`paplay` / `pw-play` / `aplay` / `afplay` / PowerShell).

## Install / remove background service

Autostart is installed automatically when protection is turned **On**. The **Service** tab can install or remove it manually.

Packaged uninstall also removes autostart for **.deb** (`afterRemove`) and **Windows NSIS** (`customUnInstall`). **AppImage** and **macOS .dmg** have no uninstall hook — use **Remove Autostart** in the Service tab (or the scripts below).

```bash
# Linux
bash install/linux/install.sh /path/to/lid-close-alarm-daemon
bash install/linux/uninstall.sh

# macOS
bash install/macos/install.sh /path/to/lid-close-alarm-daemon
bash install/macos/uninstall.sh

# Windows (PowerShell)
powershell -ExecutionPolicy Bypass -File install/windows/install-task.ps1 C:\path\to\lid-close-alarm-daemon.exe
powershell -ExecutionPolicy Bypass -File install/windows/uninstall-task.ps1
```

## Config & IPC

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

## Troubleshooting

- **No lid events on Linux:** Check `busctl get-property org.freedesktop.UPower /org/freedesktop/UPower org.freedesktop.UPower LidIsClosed`. Ensure your session has D-Bus access to UPower.
- **Daemon won't start:** See `daemon.log` in the config directory.
- **No sound:** Install a player (`pulseaudio-utils` for `paplay`, `pipewire` for `pw-play`, or `alsa-utils` for `aplay` on Linux).
- **Unlock UI doesn't appear:** The daemon must be running in your graphical session (not only over SSH without display).

## Positioning

See [POSITIONING.md](./POSITIONING.md).
