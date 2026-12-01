# Webstorio store setup (Official Builds)

Site code expects Online Store + Payment Gateway with USD Polar checkout.

## Config (CLI ≥ 0.2.6)

Authored in `website/webstorio.config.ts` and synced on `webstorio push`:

```ts
features: {
  online_store: true,
  payment_gateway: true,
},
store: {
  currency: "USD",
  defaultReturnPath: "/download",
},
```

That covers currency + payment return path — no need to set them again in the dashboard.

## Local preview

`dev.dataMode: "local"` with fixtures in `website/data/store/`:

- `store.json` — USD store + default return path
- `products/official-builds.json` — slug **`official-builds`** at **14.99** + download URLs + `autoFulfillOnPaid`

Restart `npx webstorio dev` after changing fixtures. Dummy mode only ships `product-alpha` / `product-beta`, which breaks checkout.

## Dashboard / ops checklist

1. ~~Publish the site (`npx webstorio push --publish` from `website/`).~~
2. ~~Features: **Online Store** + **Payment Gateway** (also in config `features`).~~
3. ~~Currency USD~~ — `store.currency` in config.
4. ~~Default return path `/download`~~ — `store.defaultReturnPath` in config.
5. ~~Store → Payments: platform Polar (default for USD).~~
6. ~~Keep **Email customers a receipt with their order link** enabled (`customerOrderEmail`).~~
7. Product **Official Builds** — prod (`4da09be0-…`, slug **`official-builds`**, **14.99**, published).
   - **Digital downloads**: v0.1.3 GitHub Release URLs (Linux + Windows; macOS coming soon)
   - **Auto-fulfill when paid**: on
   - Per release: update those URLs (MCP / dashboard / fixture) to match the new tag
   - Push `store.defaultReturnPath` via `npx webstorio push` if remote `configJson` is still empty.

## Buyer path

`/download` (no token) → cart seeded with `official-builds` → `/store/checkout` →  
`createOrder({ returnUrl: https://…/download })` → Polar →  
`/download?ws_order_token=…` → `trackOrder` → deliverables when **fulfilled**.

Webstorio persists `order.returnUrl` with `ws_order_token` appended and emails that URL to the buyer after payment (`StoreOrderCustomerEmail`).

## Fulfillment

With **Auto-fulfill when paid** on Official Builds, payment success marks the order **fulfilled**.

The `/download` page uses the order token only as a gate. Once **fulfilled**, it loads the **latest** installer URLs from the live Official Builds product (fallback: `APP_VERSION` GitHub Release assets). Past buyers therefore get current builds without refreshing old order snapshots.

Per release: update the product’s digital download URLs (MCP / dashboard / `official-builds.json`), bump `APP_VERSION`, and ship. Until fulfilled, the download page shows “preparing downloads” and no file URLs.

**Soft paywall note:** If you host on public GitHub Release assets, anyone who finds the URL can download. The store still gates the download *page*; treat that as convenience hosting, not DRM.

## Support: lost token

1. Ask buyer to open the receipt email (“View your order”).
2. If needed: Store → Orders → **Tracking token** →  
   `https://lidclosealarm.com/download?ws_order_token=<token>`

## Related

- [PRICING.md](./PRICING.md)
- [RELEASE.md](./RELEASE.md)
