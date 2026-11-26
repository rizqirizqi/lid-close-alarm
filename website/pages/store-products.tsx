import { useEffect, useState } from "react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import { CHECKOUT_URL, DOWNLOAD_URL } from "../components/site";
import {
  formatMoney,
  getSdk,
  type StoreProduct,
} from "../components/webstorio";

function productHref(product: StoreProduct): string {
  const slug =
    product.slug != null && String(product.slug).trim()
      ? String(product.slug).trim()
      : "product";
  const id = product.id ? `${slug}--${product.id}` : slug;
  return `/store/product/${encodeURIComponent(id)}`;
}

export default function StoreProductListPage() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [currency, setCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sdk = getSdk();
    if (!sdk?.getProducts) {
      setLoading(false);
      setError("Webstorio SDK is not available.");
      return;
    }

    let cancelled = false;
    Promise.all([sdk.getProducts({ limit: 24, offset: 0 }), sdk.getStore()])
      .then(([productResult, storeResult]) => {
        if (cancelled) return;
        setProducts(productResult.products ?? []);
        if (storeResult.store?.currency)
          setCurrency(storeResult.store.currency);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load products",
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pt-16 pb-10 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:pt-20">
          <div>
            <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
              Store
            </p>
            <h1 className="mt-3 font-brand-primary text-4xl font-semibold tracking-[-0.04em]">
              Products
            </h1>
            <p className="mt-3 text-white/60">
              Official Builds and related downloads.
            </p>
          </div>
          <a
            href={DOWNLOAD_URL}
            className={`inline-flex min-h-11 items-center rounded-md bg-brand-primary px-4 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
          >
            Buy / Download
          </a>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
          {loading && <p className="text-white/50">Loading…</p>}
          {error && <p className="text-red-300">{error}</p>}

          <ul className="grid gap-4 sm:grid-cols-2">
            {products.map((product) => (
              <li key={product.id}>
                <a
                  href={productHref(product)}
                  className={`block rounded-xl border border-white/10 bg-white/[0.02] p-5 text-brand-text no-underline transition-colors hover:border-brand-primary/40 ${FOCUS}`}
                >
                  <h2 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
                    {product.name ?? "Product"}
                  </h2>
                  <p className="mt-2 text-sm text-white/60">
                    {formatMoney(product.price, currency) || "View product"}
                  </p>
                </a>
              </li>
            ))}
          </ul>

          {!loading && products.length === 0 && !error && (
            <p className="text-white/55">
              No products published yet. Create{" "}
              <code className="text-brand-secondary">official-builds</code> in
              the Webstorio dashboard, or go to{" "}
              <a
                href={CHECKOUT_URL}
                className="text-brand-secondary no-underline hover:underline"
              >
                checkout
              </a>
              .
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
