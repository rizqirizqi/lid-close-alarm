import { useEffect, useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import {
  absoluteDownloadReturnUrl,
  CHECKOUT_URL,
  downloadUrlWithToken,
  OFFICIAL_BUILDS_PRICE_LABEL,
  OFFICIAL_BUILDS_SLUG,
  PLANS,
} from "../components/site";
import {
  ensureOfficialBuildsInCart,
  formatMoney,
  getSdk,
  persistOrderToken,
  type CartItem,
  type StoreProduct,
} from "../components/webstorio";

const OFFICIAL_PLAN = PLANS.find((plan) => plan.id === "official") ?? PLANS[1];

export default function StoreCheckoutPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [products, setProducts] = useState<Record<string, StoreProduct>>({});
  const [currency, setCurrency] = useState("USD");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const sdk = getSdk();
    if (!sdk?.getCart) {
      setLoading(false);
      setError("Webstorio SDK is not available.");
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        let cart = await sdk.getCart();
        if ((cart.items ?? []).length === 0) {
          await ensureOfficialBuildsInCart(sdk, OFFICIAL_BUILDS_SLUG);
          cart = await sdk.getCart();
        }

        const [store, session] = await Promise.all([
          sdk.getStore(),
          sdk.getSession?.() ?? Promise.resolve(null),
        ]);
        if (cancelled) return;

        setItems(cart.items ?? []);
        if (store.store?.currency) setCurrency(store.store.currency);
        if (session?.user?.name) setCustomerName(session.user.name);
        if (session?.user?.email) setCustomerEmail(session.user.email);

        const loaded: Record<string, StoreProduct> = {};
        await Promise.all(
          (cart.items ?? []).map(async (item) => {
            const result = await sdk.getProductById(item.productId);
            loaded[item.productId] = result.product;
          }),
        );
        if (cancelled) return;
        setProducts(loaded);
        setLoading(false);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load checkout",
        );
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sdk = getSdk();
    if (!sdk?.createOrder) return;

    setSubmitting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const cart = await sdk.getCart();
      const lineItems = cart.items ?? [];
      if (lineItems.length === 0) {
        throw new Error("Your cart is empty");
      }

      const result = await sdk.createOrder({
        customer: {
          name: customerName.trim(),
          email: customerEmail.trim(),
        },
        items: lineItems,
        returnUrl: absoluteDownloadReturnUrl(),
      });

      const token = result.order.trackingToken?.trim();
      if (token) persistOrderToken(token);

      const checkoutUrl = result.payment?.checkoutUrl?.trim();
      await sdk.clearCart?.();

      if (checkoutUrl) {
        setStatusMessage("Redirecting to secure checkout…");
        window.location.assign(checkoutUrl);
        return;
      }

      if (token) {
        setStatusMessage("Order created. Opening your download page…");
        window.location.assign(downloadUrlWithToken(token));
        return;
      }

      throw new Error(
        "Payment checkout URL missing. Enable Payment Gateway (USD / Polar) in the Webstorio dashboard.",
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Checkout failed");
      setSubmitting(false);
    }
  }

  const total = items.reduce((sum, item) => {
    const price = products[item.productId]?.price ?? 0;
    return sum + price * item.quantity;
  }, 0);

  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6 lg:pt-20">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            Checkout
          </p>
          <h1 className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.04em]">
            Official Builds
          </h1>
          <p className="mt-4 max-w-2xl text-white/60">{OFFICIAL_PLAN.blurb}</p>
          <p className="mt-4 font-brand-primary text-3xl font-semibold tracking-[-0.03em]">
            {OFFICIAL_BUILDS_PRICE_LABEL}
            <span className="ml-2 text-sm font-normal tracking-normal text-white/50">
              {OFFICIAL_PLAN.cadence}
            </span>
          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {OFFICIAL_PLAN.points.map((point) => (
              <li key={point} className="flex gap-2 text-sm text-white/75">
                <Check
                  className="mt-0.5 size-4 shrink-0 text-brand-secondary"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
          {loading && <p className="text-white/50">Loading…</p>}
          {error && (
            <p className="rounded-md border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-100">
              {error}
            </p>
          )}
          {statusMessage && (
            <p className="rounded-md border border-brand-secondary/30 bg-brand-secondary/10 px-4 py-3 text-sm text-brand-text">
              {statusMessage}
            </p>
          )}

          {!loading && !statusMessage && (
            <>
              <ul className="space-y-3">
                {items.length === 0 && (
                  <li className="text-white/50">
                    Cart is empty.{" "}
                    <a
                      href={CHECKOUT_URL}
                      className="text-brand-secondary no-underline hover:underline"
                    >
                      Retry
                    </a>
                  </li>
                )}
                {items.map((item) => (
                  <li
                    key={item.productId}
                    className="flex items-center justify-between gap-4 border-b border-white/10 py-3"
                  >
                    <span>
                      {products[item.productId]?.name ?? "Official Builds"} ×{" "}
                      {item.quantity}
                    </span>
                    <span className="text-sm text-white/55">
                      {formatMoney(
                        (products[item.productId]?.price ?? 0) * item.quantity,
                        currency,
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              {items.length > 0 && (
                <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
                  <p className="text-sm font-medium text-brand-text">
                    Total: {formatMoney(total, currency)}
                  </p>
                  <label className="block">
                    <span className="mb-1.5 block text-sm text-white/70">
                      Name
                    </span>
                    <input
                      className={`w-full rounded-md border border-white/20 bg-[#070C16] px-3 py-2.5 text-brand-text ${FOCUS}`}
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      aria-label="Name"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm text-white/70">
                      Email
                    </span>
                    <input
                      type="email"
                      className={`w-full rounded-md border border-white/20 bg-[#070C16] px-3 py-2.5 text-brand-text ${FOCUS}`}
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      aria-label="Email"
                    />
                  </label>
                  <p className="text-xs text-white/45">
                    Use a real inbox — after payment you get a receipt email
                    with your private download link.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg hover:opacity-90 disabled:opacity-60 ${FOCUS}`}
                  >
                    {submitting ? "Starting checkout…" : "Pay with Polar"}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
