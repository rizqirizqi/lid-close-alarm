import { useEffect, useState } from "react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import { CHECKOUT_URL } from "../components/site";
import {
  formatMoney,
  getSdk,
  type StoreProduct,
} from "../components/webstorio";

function parseProductParam(raw: string): { slug: string; id?: string } {
  const decoded = decodeURIComponent(raw);
  const sep = decoded.lastIndexOf("--");
  if (sep > 0) {
    return {
      slug: decoded.slice(0, sep),
      id: decoded.slice(sep + 2) || undefined,
    };
  }
  return { slug: decoded };
}

export default function StoreProductDetailPage() {
  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [currency, setCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sdk = getSdk();
    if (!sdk?.getPathParams) {
      setLoading(false);
      setError("Webstorio SDK is not available.");
      return;
    }

    const { product_slug: raw } = sdk.getPathParams();
    if (!raw) {
      setLoading(false);
      setError("Missing product slug in the URL.");
      return;
    }

    const { slug, id } = parseProductParam(raw);
    let cancelled = false;
    const load = id ? sdk.getProductById(id) : sdk.getProductBySlug(slug);

    Promise.all([load, sdk.getStore()])
      .then(([productResult, storeResult]) => {
        if (cancelled) return;
        setProduct(productResult.product ?? null);
        if (storeResult.store?.currency)
          setCurrency(storeResult.store.currency);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load product");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleBuy() {
    const sdk = getSdk();
    if (!sdk?.addToCart || !product) return;
    setBusy(true);
    setError(null);
    try {
      if (sdk.setCartItems) {
        await sdk.setCartItems([{ productId: product.id, quantity: 1 }]);
      } else {
        await sdk.clearCart?.();
        await sdk.addToCart(product.id, 1);
      }
      window.location.assign(CHECKOUT_URL);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not start checkout");
      setBusy(false);
    }
  }

  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6 lg:pt-20">
          <a
            href="/store/products"
            className="text-sm text-white/55 no-underline hover:text-brand-text"
          >
            ← Products
          </a>

          {loading && <p className="mt-8 text-white/50">Loading…</p>}
          {error && <p className="mt-8 text-red-300">{error}</p>}

          {!loading && product && (
            <div className="mt-8">
              <h1 className="font-brand-primary text-4xl font-semibold tracking-[-0.04em]">
                {product.name ?? "Product"}
              </h1>
              <p className="mt-3 text-lg text-brand-primary">
                {formatMoney(product.price, currency)}
              </p>
              {product.description && (
                <p className="mt-5 max-w-2xl text-white/60">
                  {product.description}
                </p>
              )}
              <button
                type="button"
                onClick={handleBuy}
                disabled={busy}
                className={`mt-8 inline-flex min-h-11 items-center rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg hover:opacity-90 disabled:opacity-60 ${FOCUS}`}
              >
                {busy ? "Starting…" : "Buy now"}
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
