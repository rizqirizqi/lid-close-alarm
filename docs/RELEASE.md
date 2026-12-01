# Release process

## Version

Keep these in sync at `0.1.5` (or the next semver):

- root `package.json`
- `app/package.json`
- `daemon/package.json`
- `daemon/Cargo.toml`

## What ships where

| Channel | Contents |
| --- | --- |
| GitHub tag + Release | **App/daemon/installer** release notes + Official Build assets |
| GitHub Actions artifacts | Same installers (90-day retention) for debugging |
| Webstorio product digital downloads | Stable links to those GitHub Release assets |
| Site `/download?ws_order_token=…` | Buyer-facing links from `trackOrder` after fulfillment |

GitHub tags, `docs/releases/vX.Y.Z.md`, and Release workflow are **app-only**. Website-only changes: push `main` and publish Webstorio — no tag, no GitHub release notes.

### GitHub asset limits

- **Per file:** under **2 GiB** (700–900MB AppImage/deb is fine)
- **Per release:** up to **1000** assets; no documented total-size or bandwidth cap

## Cut a release

1. Update `docs/releases/vX.Y.Z.md` from `docs/releases/TEMPLATE.md`
2. Commit version bumps + notes on `main`
3. Tag and push:

```bash
git tag -a v0.1.5 -m "Lid Close Alarm v0.1.5"
git push origin main --tags
```

4. Wait for **Release** workflow (matrix: Linux / Windows / macOS) — it attaches `.AppImage` / `.deb` / `.exe` / `.dmg` to the GitHub Release
5. Update Webstorio **Official Builds → Digital downloads** URLs for the new version (keep **Auto-fulfill when paid** on). Or edit `website/data/store/products/official-builds.json` and push

Example URLs:

```text
https://github.com/rizqirizqi/lid-close-alarm/releases/download/v0.1.5/LidCloseAlarm-0.1.5-linux-x86_64.AppImage
https://github.com/rizqirizqi/lid-close-alarm/releases/download/v0.1.5/LidCloseAlarm-0.1.5-linux-amd64.deb
https://github.com/rizqirizqi/lid-close-alarm/releases/download/v0.1.5/LidCloseAlarm-0.1.5-win-x64.exe
https://github.com/rizqirizqi/lid-close-alarm/releases/download/v0.1.5/LidCloseAlarm-0.1.5-mac-arm64.dmg
```

Exact filenames follow electron-builder `artifactName` (`LidCloseAlarm-${version}-${os}-${arch}.${ext}`). Check the release page after the workflow finishes.

6. Publish the Webstorio site if the product fixture changed

### Fulfill a paid order

With auto-fulfill enabled, nothing to do after payment — buyer refresh on `/download?ws_order_token=…` shows the buttons.

Manual fallback: Store → Orders → **Load from products** → mark **fulfilled**.

### Lost download link

1. Buyer should check the **receipt email** (includes `order.returnUrl` with `ws_order_token`).
2. Fallback: dashboard order detail **Tracking token** → send  
   `https://lidclosealarm.com/download?ws_order_token=<trackingToken>`  
   (match by customer email).

### Manual / local Linux package

```bash
npm ci
npm run package
./scripts/prepare-official-builds.sh 0.1.5
```

Artifacts land in `release-artifacts/0.1.5/` (gitignored) with SHA-256 checksums.

### Workflow dispatch

Actions → **Release** → Run workflow → enter version label to rebuild installers without a new tag (artifacts only; no GitHub Release unless you push a `v*` tag).

## Signing

### Current

**Windows — unsigned (intentional)**

- No Authenticode / Azure Artifact Signing for now (cost vs. app size)
- Smart App Control may block `Lid Close Alarm.exe` with “could not verify its publisher”
- Workaround for buyers: Windows Security → App & browser control → Smart App Control → **Off**, then reinstall/run (turning Off is usually permanent without a Windows reset)
- Documented on `/setup` and product copy — do not claim Windows builds are signed

**macOS — ad-hoc**

Until Apple Developer ID + notarization secrets are configured:

- `app/package.json` sets `mac.identity: "-"` (ad-hoc) and `hardenedRuntime: false`
- Release CI keeps `CSC_IDENTITY_AUTO_DISCOVERY=false` so no accidental cert lookup
- `afterSign` + a Release job step run `codesign --verify --deep --strict` so broken Apple Silicon seals cannot ship
- Quarantined downloads: double-click **Install Lid Close Alarm** in the DMG (copies to Applications, `xattr -cr`, launches). Fallback: Privacy & Security → Open Anyway (see `/setup`)

### Later (optional)

- macOS: set `CSC_LINK`, `CSC_KEY_PASSWORD`, Apple notarization secrets; set a real `mac.identity`, turn `hardenedRuntime` on, drop forced ad-hoc `-`
- Windows: Authenticode or Azure Artifact Signing via electron-builder, only if volume justifies it
