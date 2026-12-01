export const SITE_NAME = "Lid Close Alarm";
export const TAGLINE =
  "Step away from your laptop. Alarm screams if the lid closes.";
export const SITE_URL = "https://lidclosealarm.com";
export const GITHUB_URL = "https://github.com/rizqirizqi/lid-close-alarm";
export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;
export const DOWNLOAD_URL = "/download";
export const SETUP_URL = "/setup";
export const CHECKOUT_URL = "/store/checkout";
export const PRICING_HASH = "/#pricing";
export const OFFICIAL_BUILDS_SLUG = "official-builds";
export const OFFICIAL_BUILDS_PRICE_LABEL = "$14.99";
/** Current Official Builds app version (keep in sync with app/package.json). */
export const APP_VERSION = "0.1.6";
export const ORDER_TOKEN_STORAGE_KEY = "lca_order_token";

export const NAV_ITEMS = [
  { href: "/#how", label: "How it works" },
  { href: "/#why", label: "Why us" },
  { href: SETUP_URL, label: "Setup" },
  { href: PRICING_HASH, label: "Pricing" },
  { href: GITHUB_URL, label: "GitHub" },
  { href: GITHUB_ISSUES_URL, label: "Report a bug" },
] as const;

export const OFFICIAL_PLAN = {
  id: "official",
  name: "Official Builds",
  price: OFFICIAL_BUILDS_PRICE_LABEL,
  cadence: "lifetime",
  blurb:
    "Ready-to-run apps for your laptop. Pay once, keep your private download link forever, and help keep this project going.",
  cta: "Buy Official Builds",
  href: CHECKOUT_URL,
  points: [
    "Apps for Linux and Windows (macOS coming soon)",
    "Lifetime — pay once, no subscription",
    "Includes updates",
    "Private download link by email",
    "Helps keep this project going",
    "Priority help with install issues",
  ],
} as const;

export function downloadUrlWithToken(token: string): string {
  return `${DOWNLOAD_URL}?ws_order_token=${encodeURIComponent(token)}`;
}

export function absoluteDownloadReturnUrl(): string {
  if (typeof window === "undefined") return DOWNLOAD_URL;
  return `${window.location.origin}${DOWNLOAD_URL}`;
}
