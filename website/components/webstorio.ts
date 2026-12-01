import {
  APP_VERSION,
  GITHUB_URL,
  OFFICIAL_BUILDS_SLUG,
  ORDER_TOKEN_STORAGE_KEY,
} from "./site";

export type CartItem = { productId: string; quantity: number };

export type OrderDeliverable = {
  id: string;
  url: string;
  filename: string;
  mimeType: string | null;
  sizeBytes?: number | null;
};

export type StoreProduct = {
  id: string;
  slug?: string;
  name?: string;
  description?: string;
  price?: number;
  currency?: string;
  imagesJson?: string[] | string;
  /** Present when the runtime exposes digital downloads (may be omitted on public catalog). */
  deliverablesJson?: OrderDeliverable[] | null;
  autoFulfillOnPaid?: boolean;
};

export type TrackedOrder = {
  id: string;
  status: string;
  fulfillmentStage: string | null;
  total: number;
  currency: string;
  paidAt: string | null;
  fulfilledAt: string | null;
  deliverables: OrderDeliverable[];
  payment: {
    id: string;
    status: string;
    checkoutUrl?: string | null;
    expiresAt: string | null;
  } | null;
};

export type CreateOrderResult = {
  order: {
    id: string;
    status: string;
    trackingToken?: string | null;
  };
  payment?: {
    checkoutUrl?: string | null;
    status?: string;
  } | null;
};

export type WebstorioSdk = {
  getCart: () => Promise<{ items: CartItem[] }>;
  clearCart?: () => Promise<unknown>;
  addToCart: (productId: string, quantity?: number) => Promise<unknown>;
  setCartItems?: (items: CartItem[]) => Promise<{ items: CartItem[] }>;
  getProductById: (id: string) => Promise<{ product: StoreProduct }>;
  getProductBySlug: (slug: string) => Promise<{ product: StoreProduct }>;
  getProducts: (options?: {
    limit?: number;
    offset?: number;
  }) => Promise<{ products: StoreProduct[] }>;
  getStore: () => Promise<{
    store?: {
      currency?: string;
      payments?: { enabled?: boolean; methods?: string[] };
    };
  }>;
  getPathParams: () => Record<string, string>;
  createOrder: (payload: {
    customer?: { name?: string; email?: string; phone?: string };
    items: CartItem[];
    notes?: string;
    returnUrl?: string;
  }) => Promise<CreateOrderResult>;
  trackOrder: (token: string) => Promise<{ order: TrackedOrder }>;
  retryPayment: (token: string) => Promise<{
    order: TrackedOrder;
    payment?: { checkoutUrl?: string | null } | null;
  }>;
};

export function getSdk(): WebstorioSdk | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { webstorio?: WebstorioSdk }).webstorio;
}

export function readOrderTokenFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const token =
    params.get("ws_order_token")?.trim() || params.get("token")?.trim() || "";
  return token || null;
}

export function persistOrderToken(token: string): void {
  try {
    sessionStorage.setItem(ORDER_TOKEN_STORAGE_KEY, token);
    localStorage.setItem(ORDER_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore quota / private mode
  }
}

export function loadPersistedOrderToken(): string | null {
  try {
    return (
      sessionStorage.getItem(ORDER_TOKEN_STORAGE_KEY) ||
      localStorage.getItem(ORDER_TOKEN_STORAGE_KEY) ||
      null
    );
  } catch {
    return null;
  }
}

export function formatMoney(
  amount: number | undefined,
  currency: string,
): string {
  if (typeof amount !== "number") return "";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: currency === "USD" ? 2 : 0,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export async function ensureOfficialBuildsInCart(
  sdk: WebstorioSdk,
  slug: string,
): Promise<StoreProduct> {
  let product: StoreProduct | undefined;
  try {
    const result = await sdk.getProductBySlug(slug);
    product = result.product;
  } catch {
    product = undefined;
  }
  if (!product?.id) {
    throw new Error(
      `Product "${slug}" not found. For local preview use dataMode "local" with data/store/products/${slug}.json, or publish that slug in the Webstorio dashboard.`,
    );
  }
  if (sdk.setCartItems) {
    await sdk.setCartItems([{ productId: product.id, quantity: 1 }]);
  } else {
    await sdk.clearCart?.();
    await sdk.addToCart(product.id, 1);
  }
  return product;
}

function isMacInstallerFilename(filename: string): boolean {
  const name = filename.toLowerCase();
  return (
    name.includes("mac") ||
    name.includes("darwin") ||
    name.endsWith(".dmg") ||
    name.endsWith(".pkg")
  );
}

function normalizeDeliverables(
  value: OrderDeliverable[] | null | undefined,
): OrderDeliverable[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item.url === "string" && item.url.trim())
    .map((item, index) => ({
      id: item.id || `deliverable-${index}`,
      url: item.url.trim(),
      filename:
        (item.filename && item.filename.trim()) ||
        item.url.split("/").pop() ||
        `download-${index + 1}`,
      mimeType: item.mimeType ?? null,
      sizeBytes: item.sizeBytes ?? null,
    }))
    .filter((item) => !isMacInstallerFilename(item.filename));
}

/** Fallback when the storefront product payload omits digital download URLs. */
export function officialBuildInstallersFromVersion(
  version: string = APP_VERSION,
): OrderDeliverable[] {
  const base = `${GITHUB_URL}/releases/download/v${version}`;
  return [
    {
      id: "linux-appimage",
      url: `${base}/LidCloseAlarm-${version}-linux-x86_64.AppImage`,
      filename: `LidCloseAlarm-${version}-linux-x86_64.AppImage`,
      mimeType: "application/octet-stream",
    },
    {
      id: "linux-deb",
      url: `${base}/LidCloseAlarm-${version}-linux-amd64.deb`,
      filename: `LidCloseAlarm-${version}-linux-amd64.deb`,
      mimeType: "application/vnd.debian.binary-package",
    },
    {
      id: "win-nsis",
      url: `${base}/LidCloseAlarm-${version}-win-x64.exe`,
      filename: `LidCloseAlarm-${version}-win-x64.exe`,
      mimeType: "application/vnd.microsoft.portable-executable",
    },
  ];
}

/**
 * Latest Official Builds installers for a fulfilled buyer.
 * Prefers live product deliverables; falls back to APP_VERSION GitHub assets
 * so older order snapshots are not sticky.
 */
export async function loadLatestOfficialBuildDeliverables(
  sdk: WebstorioSdk,
  slug: string = OFFICIAL_BUILDS_SLUG,
): Promise<OrderDeliverable[]> {
  try {
    const { product } = await sdk.getProductBySlug(slug);
    const fromProduct = normalizeDeliverables(product.deliverablesJson);
    if (fromProduct.length > 0) return fromProduct;
  } catch {
    // Public catalog may omit deliverablesJson by design.
  }
  return officialBuildInstallersFromVersion();
}
