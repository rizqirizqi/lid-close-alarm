# Webstorio store setup (Official Builds)

Site code expects Online Store + Payment Gateway with USD Polar checkout.

## Local preview

`webstorio.config.ts` uses `dev.dataMode: "local"` with fixtures in `website/data/store/`:

- `store.json` — USD store + default return path
- `products/official-builds.json` — slug **`official-builds`** at **14.99**

Restart `npx webstorio dev` after changing fixtures. Dummy mode only ships `product-alpha` / `product-beta`, which breaks checkout.

## Dashboard checklist

1. Publish the site (`npx webstorio push --publish` from `website/`).
2. Enable **Online Store** and **Payment Gateway**.
3. Store → Settings: currency **USD**.
4. Store → Settings: default return path **`/download`** (recommended; checkout also passes absolute `returnUrl`).
5. Store → Payments: platform Polar (default for USD).
6. Keep **Email customers a receipt with their order link** enabled (`customerOrderEmail`).
7. Create product:
   - Name: `Official Builds`
   - Slug: **`official-builds`** (required by site helpers)
   - Price: **14.99**
   - Status: **published**

## Buyer path

`/download` (no token) → cart seeded with `official-builds` → `/store/checkout` →  
`createOrder({ returnUrl: https://…/download })` → Polar →  
`/download?ws_order_token=…` → `trackOrder` → deliverables when **fulfilled**.

Webstorio persists `order.returnUrl` with `ws_order_token` appended and emails that URL to the buyer after payment (`StoreOrderCustomerEmail`).

## Fulfillment

After payment (`paid`):

1. Upload installer files as **deliverables** on the order.
2. Set status to **fulfilled**.

Until fulfilled, the download page shows “preparing downloads” and no file URLs.

## Support: lost token

1. Ask buyer to open the receipt email (“View your order”).
2. If needed: Store → Orders → **Tracking token** →  
   `https://<subdomain>.webstor.io/download?ws_order_token=<token>`

## Related

- [PRICING.md](./PRICING.md)
- [RELEASE.md](./RELEASE.md)
