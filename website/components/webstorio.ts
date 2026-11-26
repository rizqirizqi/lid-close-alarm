import { ORDER_TOKEN_STORAGE_KEY } from "./site";

export type CartItem = { productId: string; quantity: number };

export type StoreProduct = {
  id: string;
  slug?: string;
  name?: string;
  description?: string;
  price?: number;
  currency?: string;
  imagesJson?: string[] | string;
};

export type OrderDeliverable = {
  id: string;
  url: string;
  filename: string;
  mimeType: string | null;
  sizeBytes?: number | null;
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
  getSession?: () => Promise<{
    user?: { name?: string; email?: string };
  } | null>;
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
