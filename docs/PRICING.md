# Pricing

Launch offer for Lid Close Alarm while staying open source (MIT).

## Decision

| Plan | Price | What you get |
| --- | --- | --- |
| **Community** | **Free** | Full source, self-build, all local features forever (MIT) |
| **Official Builds** | **$14.99** one-time | Signed installers for Linux, Windows, and macOS + updates through the 1.x line |

No subscription for core protection. No account required to run the app.

## Why this shape

- Local lid alarm alone is racing to **$0** (Yowl, free Clyde, OSS forks). Don’t charge for the siren.
- Competitors that sell convenience / phone alerts land around **$10–25** one-time or **~$12/yr** (Unplug Alarm, Laptop Guard, Clyde paid).
- Selling **signed, ready-to-run binaries** keeps the code open and monetizes convenience — most users won’t compile Rust + Electron.

## What stays free forever

- Lid detection, looping alarm, sleep inhibit, password unlock UI
- Settings app, dock/clamshell skip, autostart helpers
- Localhost IPC API
- Ability to build from source on Linux, Windows, and macOS

## What Official Builds pays for

- Notarized / signed / packaged installers (dmg, NSIS, AppImage/deb as available)
- Private download page (`/download`) with platform buttons after purchase
- Binary updates for the 1.x series after purchase
- Priority triage for installer / signing issues

**Distribution rule:** Official Build binaries are **not** attached to GitHub Releases. GitHub is source-only; paid installers ship only via the site download page after purchase.

## Phase 2 (not in launch price)

Optional paid companion later (phone push, photo evidence) as a separate **Pro Alerts** add-on (~$12/yr or ~$25 lifetime), without locking the open-source core.

## Checkout status

Checkout for Official Builds opens with the first signed public release. Until then, join the waitlist: [lid-close-alarm.webstor.io/form/builds-waitlist](https://lid-close-alarm.webstor.io/form/builds-waitlist).

## Site copy (short)

**Community — Free**  
Build from source. Same alarm. Same password unlock. MIT.

**Official Builds — $14.99 once**  
Signed installers for Linux, Windows, and macOS. Skip the compile step.
