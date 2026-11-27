import { useEffect, useState } from "react";
import { ArrowRight, Check, Copy, Download, RefreshCw } from "lucide-react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import {
  CHECKOUT_URL,
  downloadUrlWithToken,
  GITHUB_URL,
  OFFICIAL_BUILDS_SLUG,
  SETUP_URL,
} from "../components/site";
import {
  ensureOfficialBuildsInCart,
  getSdk,
  loadPersistedOrderToken,
  persistOrderToken,
  readOrderTokenFromUrl,
  type OrderDeliverable,
  type TrackedOrder,
} from "../components/webstorio";

type PageMode = "routing" | "checkout-redirect" | "tracking" | "error";

function statusLabel(status: string): string {
  switch (status) {
    case "pending":
      return "Waiting for payment";
    case "paid":
    case "processing":
      return "Payment received — preparing downloads";
    case "fulfilled":
      return "Ready to download";
    case "cancelled":
      return "Order cancelled";
    default:
      return status;
  }
}

export default function Page() {
  const [mode, setMode] = useState<PageMode>("routing");
  const [token, setToken] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyDone, setCopyDone] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const fromUrl = readOrderTokenFromUrl();
    const fromStore = loadPersistedOrderToken();
    const nextToken = fromUrl || fromStore;

    if (!nextToken) {
      setMode("checkout-redirect");
      return;
    }

    if (fromUrl) persistOrderToken(fromUrl);
    setToken(nextToken);
    setMode("tracking");
  }, []);

  useEffect(() => {
    if (mode !== "checkout-redirect") return;

    const sdk = getSdk();
    let cancelled = false;

    (async () => {
      try {
        if (!sdk?.getProductBySlug) {
          window.location.replace(CHECKOUT_URL);
          return;
        }
        await ensureOfficialBuildsInCart(sdk, OFFICIAL_BUILDS_SLUG);
        if (cancelled) return;
        window.location.replace(CHECKOUT_URL);
      } catch {
        if (!cancelled) window.location.replace(CHECKOUT_URL);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    if (mode !== "tracking" || !token) return;

    const sdk = getSdk();
    if (!sdk?.trackOrder) {
      setError("Webstorio SDK is not available.");
      setMode("error");
      return;
    }

    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      try {
        const result = await sdk!.trackOrder(token!);
        if (cancelled) return;
        setOrder(result.order);
        setError(null);

        const status = result.order.status;
        const shouldKeepPolling =
          status === "pending" ||
          status === "paid" ||
          status === "processing" ||
          (status === "fulfilled" &&
            (result.order.deliverables?.length ?? 0) === 0);

        if (shouldKeepPolling) {
          timer = window.setTimeout(poll, 4000);
        }
      } catch (err: unknown) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load order");
      }
    }

    poll();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [mode, token]);

  async function handleCopyLink() {
    if (!token) return;
    const url = `${window.location.origin}${downloadUrlWithToken(token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopyDone(true);
      window.setTimeout(() => setCopyDone(false), 2000);
    } catch {
      setError("Could not copy link — select the URL from the address bar.");
    }
  }

  async function handleRetryPayment() {
    if (!token) return;
    const sdk = getSdk();
    if (!sdk?.retryPayment) return;
    setRetrying(true);
    setError(null);
    try {
      const result = await sdk.retryPayment(token);
      const checkoutUrl =
        result.payment?.checkoutUrl || result.order.payment?.checkoutUrl;
      if (checkoutUrl) {
        window.location.assign(checkoutUrl);
        return;
      }
      setOrder(result.order);
      setError("No checkout URL returned. Try again in a moment.");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to restart payment",
      );
    } finally {
      setRetrying(false);
    }
  }

  function handleInstallerDownload() {
    window.setTimeout(() => {
      window.location.assign(SETUP_URL);
    }, 400);
  }

  const deliverables: OrderDeliverable[] = order?.deliverables ?? [];
  const isFulfilled = order?.status === "fulfilled";
  const isPendingPayment = order?.status === "pending";
  const isPreparing =
    order?.status === "paid" ||
    order?.status === "processing" ||
    (isFulfilled && deliverables.length === 0);

  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6 lg:pt-20">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            Official Builds
          </p>
          <h1 className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
            Download
          </h1>
          <p className="mt-5 text-lg text-white/65">
            {mode === "checkout-redirect" || mode === "routing"
              ? "Opening checkout for Official Builds…"
              : "Your installers unlock on this private order link after payment and fulfillment."}
          </p>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          {(mode === "routing" || mode === "checkout-redirect") && (
            <p className="text-white/50">Redirecting to checkout…</p>
          )}

          {error && (
            <p className="mb-6 rounded-md border border-red-500/30 bg-red-950/40 px-4 py-3 text-sm text-red-100">
              {error}
            </p>
          )}

          {mode === "tracking" && token && (
            <div className="space-y-8">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5">
                <p className="text-sm text-white/55">Order status</p>
                <p className="mt-1 font-brand-primary text-xl font-medium">
                  {order ? statusLabel(order.status) : "Loading…"}
                </p>
                {order?.id && (
                  <p className="mt-2 font-mono text-xs text-white/40">
                    {order.id.slice(0, 8)}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-md border border-white/20 px-4 text-sm font-medium text-brand-text hover:border-brand-secondary/60 ${FOCUS}`}
                    aria-label="Copy private download link"
                  >
                    {copyDone ? (
                      <Check
                        className="size-4 text-brand-secondary"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                    {copyDone ? "Copied" : "Copy download link"}
                  </button>
                  {isPendingPayment && (
                    <button
                      type="button"
                      onClick={handleRetryPayment}
                      disabled={retrying}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-md bg-brand-primary px-4 text-sm font-semibold text-brand-bg hover:opacity-90 disabled:opacity-60 ${FOCUS}`}
                    >
                      <RefreshCw className="size-4" aria-hidden="true" />
                      {retrying ? "Starting…" : "Continue payment"}
                    </button>
                  )}
                </div>
                <p className="mt-4 text-xs leading-5 text-white/45">
                  This private link is also in your order receipt email. Copy it
                  here for convenience — anyone with the link can open this
                  order.
                </p>
              </div>

              {isPreparing && (
                <p className="text-sm text-white/60">
                  Payment succeeded. Downloads appear here once the order is
                  marked fulfilled with installer deliverables.
                </p>
              )}

              {isFulfilled && deliverables.length > 0 && (
                <div className="space-y-6">
                  <ul className="grid gap-4">
                    {deliverables.map((file) => (
                      <li key={file.id}>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={handleInstallerDownload}
                          className={`flex min-h-16 items-center justify-between gap-4 rounded-xl border border-white/15 bg-white/[0.03] px-5 py-4 text-brand-text no-underline transition-colors hover:border-brand-primary/50 ${FOCUS}`}
                          aria-label={`Download ${file.filename}`}
                        >
                          <div>
                            <p className="font-brand-primary text-lg font-medium tracking-[-0.02em]">
                              {file.filename}
                            </p>
                            <p className="mt-0.5 text-sm text-white/50">
                              {file.mimeType || "Installer"}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-2 text-sm font-medium text-brand-primary">
                            <Download className="size-4" aria-hidden="true" />
                            Download
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                  <a
                    href={SETUP_URL}
                    className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 sm:w-auto ${FOCUS}`}
                  >
                    Continue to setup
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </a>
                  <p className="text-sm text-white/50">
                    After the download starts, we open first-time setup and
                    power settings.
                  </p>
                </div>
              )}

              <p className="text-sm text-white/45">
                Prefer free and open source?{" "}
                <a
                  href={GITHUB_URL}
                  className="text-brand-secondary no-underline hover:underline"
                >
                  Build from source on GitHub
                </a>
                .
              </p>
            </div>
          )}

          {mode === "error" && (
            <a
              href={CHECKOUT_URL}
              className={`inline-flex min-h-11 items-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
            >
              Go to checkout
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </section>
    </main>
  );
}
