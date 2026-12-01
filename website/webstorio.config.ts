import { defineConfig } from "@webstorio/cli/config";

const TITLE = "Lid Close Alarm — laptop lid security alarm";
const DESCRIPTION =
  "Step away from your laptop. Alarm screams if the lid closes. Cross-platform laptop deterrent for Linux and Windows (macOS coming soon). Open source, local-first.";

export default defineConfig({
  name: "Lid Close Alarm",
  subdomain: "lid-close-alarm",
  description: DESCRIPTION,
  compatibilityDate: "2026-11-27",
  schemasDir: "schemas",
  features: {
    header: true,
    footer: true,
    content: false,
    form_and_survey: false,
    online_store: true,
    payment_gateway: true,
    user_authentication: false,
    app_data: false,
    webstorio_badge: true,
  },
  store: {
    currency: "USD",
    defaultReturnPath: "/download",
  },
  branding: {
    colors: {
      primary: "#F59E0B",
      secondary: "#38BDF8",
      background: "#0B1220",
      text: "#E8EDF5",
    },
    fonts: {
      primary: "custom:Space Grotesk",
      secondary: "custom:Source Sans 3",
    },
    brandInfoFile: "brand/brand-info.md",
    designSystemFile: "brand/design-system.md",
    favicon: "favicon.svg",
    defaultOgImage: "assets/dashboard-protected.jpg",
  },
  components: [
    { file: "components/_header.tsx", slug: "_header", title: "Header" },
    { file: "components/_footer.tsx", slug: "_footer", title: "Footer" },
  ],
  pages: [
    {
      file: "pages/home.tsx",
      slug: "/",
      title: TITLE,
      type: "system",
      seo: {
        title: TITLE,
        description: DESCRIPTION,
        keywords:
          "laptop lid alarm, lid close alarm, laptop anti theft, linux laptop security, macbook lid alarm, windows laptop alarm",
        ogImage: "assets/dashboard-protected.jpg",
      },
    },
    {
      file: "pages/pricing.tsx",
      slug: "/pricing",
      title: "Pricing — Lid Close Alarm",
      type: "static",
      seo: {
        title: "Pricing — Lid Close Alarm",
        description:
          "Official Builds pricing is on the homepage. $14.99 lifetime ready-to-run apps for Linux and Windows (macOS coming soon).",
        ogImage: "assets/dashboard-protected.jpg",
      },
    },
    {
      file: "pages/download.tsx",
      slug: "/download",
      title: "Download — Lid Close Alarm",
      type: "static",
      seo: {
        title: "Download Official Builds — Lid Close Alarm",
        description:
          "Buy Official Builds and download ready-to-run installers after payment. Your receipt email includes the private download link.",
        ogImage: "assets/dashboard-protected.jpg",
      },
    },
    {
      file: "pages/setup.tsx",
      slug: "/setup",
      title: "Setup — Lid Close Alarm",
      type: "static",
      seo: {
        title: "First-time setup & power settings — Lid Close Alarm",
        description:
          "Set a password, fix lid-close power settings, then arm protection. Also covers Windows Smart App Control blocks for unsigned Official Builds.",
        keywords:
          "lid close alarm setup, smart app control, windows unsigned app, laptop power settings, prevent sleep lid close, first time setup",
        ogImage: "assets/dashboard-protected.jpg",
      },
    },

    {
      file: "pages/store-products.tsx",
      slug: "store/products",
      title: "Products",
    },
    {
      file: "pages/store-product-detail.tsx",
      slug: "store/product/{product_slug}",
      title: "Product",
    },
    {
      file: "pages/store-checkout.tsx",
      slug: "store/checkout",
      title: "Checkout",
    },
  ],
  dev: {
    // Local fixtures under data/store (dummy mode only has product-alpha/beta).
    dataMode: "local",
    fixturesDir: "data",
    port: 9678,
  },
});
