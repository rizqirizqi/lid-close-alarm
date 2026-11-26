export const SITE_NAME = "Lid Close Alarm";
export const TAGLINE = "Lid closes. Alarm stays on. Password unlocks.";
export const GITHUB_URL = "https://github.com/mgsrizqi/lid-close-alarm";
export const DOWNLOAD_URL = "/download";
export const CHECKOUT_URL = "/store/checkout";
export const OFFICIAL_BUILDS_SLUG = "official-builds";
export const OFFICIAL_BUILDS_PRICE_LABEL = "$14.99";
export const ORDER_TOKEN_STORAGE_KEY = "lca_order_token";

export const NAV_ITEMS = [
  { href: "/#how", label: "How it works" },
  { href: "/#why", label: "Why us" },
  { href: "/pricing", label: "Pricing" },
  { href: DOWNLOAD_URL, label: "Download" },
  { href: GITHUB_URL, label: "GitHub" },
] as const;

export const PLANS = [
  {
    id: "community",
    name: "Community",
    price: "$0",
    cadence: "forever",
    blurb: "Full open-source core. Build it yourself. MIT license.",
    cta: "View on GitHub",
    href: GITHUB_URL,
    featured: false,
    points: [
      "Lid-close looping alarm",
      "Password unlock overlay",
      "Linux, Windows, and macOS source",
      "Local-only — no account",
    ],
  },
  {
    id: "official",
    name: "Official Builds",
    price: OFFICIAL_BUILDS_PRICE_LABEL,
    cadence: "lifetime",
    blurb:
      "Signed installers so you skip compiling Rust + Electron. Pay once — lifetime access to your download link. Buying also funds ongoing development of this open-source project.",
    cta: "Buy Official Builds",
    href: DOWNLOAD_URL,
    featured: true,
    points: [
      "Everything in Community",
      "Signed Linux / Windows / macOS installers",
      "Lifetime license — no subscription",
      "Updates through the 1.x line",
      "Supports continued open-source development",
      "Priority installer support",
    ],
  },
] as const;

export function downloadUrlWithToken(token: string): string {
  return `${DOWNLOAD_URL}?ws_order_token=${encodeURIComponent(token)}`;
}

export function absoluteDownloadReturnUrl(): string {
  if (typeof window === "undefined") return DOWNLOAD_URL;
  return `${window.location.origin}${DOWNLOAD_URL}`;
}
