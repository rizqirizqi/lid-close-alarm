# Pricing

Launch offer for Lid Close Alarm while staying open source (MIT).

## Decision

| Offer | Price | What you get |
| --- | --- | --- |
| **Official Builds** | **$14.99 USD** lifetime | Ready-to-run installers for Linux and Windows (macOS coming soon) + updates through the 1.x line |

Source stays MIT — anyone can build from GitHub for free. Official Builds are optional convenience (no subscription). No account required to run the app.

## Checkout (Webstorio USD / Polar)

1. Buyer opens [Download](https://lidclosealarm.com/download) → redirected to checkout with Official Builds in cart.
2. Name + email → `createOrder` with absolute `returnUrl` = `{origin}/download` → Polar `payment.checkoutUrl`.
3. Webstorio stores `order.returnUrl` with **`ws_order_token` already appended** (from `trackingToken` / `accessToken`).
4. After Polar, browser returns to that URL; site polls `trackOrder(token)`.
5. Deliverable links appear only when status is **`fulfilled`**.
6. Buyer also gets a **receipt email** (`customerOrderEmail`, default on) with the same `returnUrl` — so closing the browser does not lose access.

### Dashboard setup

- Enable **Online Store** + **Payment Gateway**.
- Store currency: **USD** (Polar).
- Optional: Store → Settings → default return path **`/download`** (site still overrides per order via `createOrder({ returnUrl })`).
- Keep **Email customers a receipt…** enabled.
- Publish product slug **`official-builds`** at **14.99**.

### Lost link support

1. Ask the buyer to check their receipt email first.
2. Fallback: Store → Orders → copy **Tracking token** → send  
   `https://lidclosealarm.com/download?ws_order_token=<token>`  
   (match by customer email).

## Why this shape

- Local lid alarm alone is racing to **$0**. Don’t charge for the siren.
- Competitors that sell convenience land around **$10–25** one-time.
- Selling **ready-to-run installers** keeps the code open and monetizes convenience.

## What stays free forever

- Lid detection, looping alarm, sleep inhibit, password unlock UI
- Settings app, dock/clamshell skip, autostart helpers
- Localhost IPC API
- Ability to build from source on Linux, Windows, and macOS

## What Official Builds pays for

- Packaged installers (NSIS, AppImage/deb; macOS DMG when available)
- Private tokenized download page after Polar payment
- Binary updates for the 1.x series after purchase
- Priority triage for installer / Windows Smart App Control issues

**Distribution rule:** Installers are hosted as public GitHub Release assets (under 2 GiB/file). The paid `/download?ws_order_token=…` page reveals those URLs after fulfillment — a soft paywall, not DRM.

## Phase 2 (not in launch price)

Optional paid companion later (phone push, photo evidence) as a separate **Pro Alerts** add-on (~$12/yr or ~$25 lifetime), without locking the open-source core.

## Site copy (short)

Open source under MIT — build from GitHub anytime.

**Official Builds — $14.99 once (USD), lifetime**  
Ready-to-run installers via Polar. Private download link after fulfillment (also emailed). Purchases support the project. Windows builds are unsigned — see `/setup` if Smart App Control blocks the app.
