# Release process

## Version

Keep these in sync at `0.1.0` (or the next semver):

- root `package.json`
- `app/package.json`
- `daemon/package.json`
- `daemon/Cargo.toml`

## What ships where

| Channel | Contents |
| --- | --- |
| GitHub tag + Release | Source announcement + notes only — **no installer assets** |
| GitHub Actions artifacts | Packaged Official Builds (90-day retention) for fulfillment |
| Webstorio order deliverables | Installer files attached when marking an order **fulfilled** |
| Site `/download?ws_order_token=…` | Buyer-facing links from `trackOrder` after fulfillment |

## Cut a release

1. Update `docs/releases/vX.Y.Z.md` from `docs/releases/TEMPLATE.md`
2. Commit version bumps + notes on `main`
3. Tag and push:

```bash
git tag -a v0.1.0 -m "Lid Close Alarm v0.1.0"
git push origin main --tags
```

4. Wait for **Release** workflow (matrix: Linux / Windows / macOS)
5. Download `official-builds-*` artifacts from the Actions run
6. Keep artifacts ready for Webstorio **order deliverables** (per paid order, or your hosting URLs)
7. Publish the Webstorio site if needed

### Fulfill a paid order

1. Store → Orders → open the paid order
2. Upload deliverables (AppImage/deb, NSIS, dmg) with clear filenames
3. Set status to **fulfilled** (required — `trackOrder` only returns deliverables when fulfilled)
4. Buyer refreshes `/download?ws_order_token=…` and sees download buttons

### Lost download link

1. Buyer should check the **receipt email** (includes `order.returnUrl` with `ws_order_token`).
2. Fallback: dashboard order detail **Tracking token** → send  
   `https://lid-close-alarm.webstor.io/download?ws_order_token=<trackingToken>`  
   (match by customer email).

### Manual / local Linux package

```bash
npm ci
npm run package
./scripts/prepare-official-builds.sh 0.1.0
```

Artifacts land in `release-artifacts/0.1.0/` (gitignored) with SHA-256 checksums.

### Workflow dispatch

Actions → **Release** → Run workflow → enter version label to rebuild installers without a new tag.

## Signing (later)

- macOS: set `CSC_LINK`, `CSC_KEY_PASSWORD`, Apple notarization secrets; drop `CSC_IDENTITY_AUTO_DISCOVERY=false` for signed builds
- Windows: Authenticode cert via electron-builder env
- Until then, first public Official Builds may be unsigned — disclose on the download page
