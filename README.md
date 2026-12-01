# Lid Close Alarm

**Step away from your laptop. Alarm screams if the lid closes.**

A loud laptop deterrent for cafés, libraries, and shared desks. When the lid closes, a looping alarm starts and keeps going until **you** enter your password. Opening the lid does **not** disarm it.

![Demo: arm → alarm → unlock](docs/assets/demo.gif)

Open source · Runs locally · Linux, Windows, and macOS · No account required

**Site:** [lidclosealarm.com](https://lidclosealarm.com)

## Why this exists

I love working from cafés, libraries, coworking spaces, and other public places. The hard part is never the work — it’s the two minutes away from the table.

Going to the toilet. Grabbing a coffee. Stretching my legs. Every time I leave an open laptop behind, there’s that quiet worry: what if someone closes the lid and walks off?

Lid Close Alarm is the tool I wanted for those moments. If the lid closes, a loud alarm starts and **keeps going** until I unlock it with my password — so a grab can’t stay quiet.

## Who it’s for

- You work from cafés, libraries, coworking spaces, or other public places
- You leave your laptop open when you go to the toilet, grab a coffee, or take a short walk
- That quiet “hope nobody tries anything” feeling is familiar
- You want a **local** deterrent — no cloud, no account, just a loud alarm until you unlock it

## What makes it different

1. **Alarm continues with the lid closed** — sleep is inhibited while alarming; opening the lid does not stop it  
2. **Password-gated disarm** — fullscreen unlock UI; password stays on your machine only  
3. **True cross-platform** — Linux, Windows, and macOS from one project  

## Screenshots

| Protected | Alarming | Unlock |
| --- | --- | --- |
| ![Protected dashboard](docs/assets/dashboard-protected.jpg) | ![Alarming dashboard](docs/assets/dashboard-alarming.jpg) | ![Password unlock overlay](docs/assets/unlock-overlay.jpg) |

## Features

- Arm / disarm protection from a simple settings app
- Looping full-volume alarm on lid close
- Optional system volume override (unmute + configurable %, restored on disarm; default on at 100%)
- Skip when docked / clamshell with an external display (default on)
- Autostart via systemd, launchd, or Windows Task Scheduler
- Optional custom alarm sound
- Localhost IPC API for status and control

## Quick start

### Use a packaged build

```bash
npm install
npm run package
./scripts/prepare-official-builds.sh
```

Installers land in `app/release/` and are staged to `release-artifacts/<version>/` for Official Builds.  
GitHub Releases host the installer assets; paid buyers unlock the same links via `/download` after fulfillment — see [docs/RELEASE.md](docs/RELEASE.md).

### Develop from source

```bash
npm install
npm run build
npm run dev
```

Then: set a password under **Security** → **Turn On** on the Dashboard → close the lid (or use **Simulate Lid Close**).

Full build, IPC, and service docs: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

## First-time setup

1. Start the app (or use the **Service** tab for background autostart)
2. Open **Security** and set a password
3. Open **Dashboard** and turn protection **On**
4. Close the lid — the alarm loops until you enter the password on the unlock overlay

### Windows: Smart App Control

Official Windows builds are **unsigned**. If Windows blocks `Lid Close Alarm.exe` (“could not verify its publisher”):

1. **Windows Security** → **App & browser control** → **Smart App Control settings**
2. Set Smart App Control to **Off**
3. Reinstall or launch the app again

Turning SAC Off is usually permanent without a Windows reset. Site copy: `/setup#windows`.

## Power settings (important)

If the OS suspends immediately on lid close, sound may cut out. While alarming, the daemon inhibits sleep, but aggressive power policies can still win.

| OS | Recommended lid-close action |
| --- | --- |
| Linux (GNOME/KDE) | **Do nothing** (or suspend with delay) |
| Windows | **Do nothing** (battery and plugged in) |
| macOS | Prevent sleep where possible; `pmset` if needed |

## FAQ

**Is this anti-theft / recovery software?**  
No. It is a **casual deterrent**. Use disk encryption and Find My / equivalent for recovery. A determined attacker with physical or admin access can bypass any userspace alarm.

**Does opening the lid stop the alarm?**  
No. Only the correct password on the unlock overlay disarms it.

**Does it need the internet or an account?**  
No. Everything runs locally.

**Will it work if my laptop suspends on lid close?**  
Maybe not reliably. Set lid-close to **Do nothing** (see table above) for best results.

**Forgot the password?**  
Use **Reset With Admin Approval** in Security (sudo/admin prompt). That clears the password and turns protection off.

**Does uninstalling remove the background service?**  
Yes for `.deb` and Windows NSIS. For AppImage and macOS, use **Remove Autostart** in the Service tab before deleting the app. Turning protection **On** also installs autostart automatically.

## Security note

This deters casual access when you leave your laptop open. It is **not** a hardened anti-theft system.

## Positioning

Marketing one-liner, tagline, and competitive framing: [docs/POSITIONING.md](docs/POSITIONING.md)

## License

[MIT](LICENSE)
