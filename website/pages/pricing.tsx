import { ArrowRight, Check } from "lucide-react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import { DOWNLOAD_URL, GITHUB_URL, PLANS } from "../components/site";

export default function Page() {
  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 pt-16 pb-12 sm:px-6 lg:pt-20">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            Pricing
          </p>
          <h1 className="mt-4 max-w-3xl font-brand-primary text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
            Open source core. Pay only for convenience.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-white/65">
            Community is free forever under MIT. Official Builds are a lifetime
            USD purchase via Polar — pay once, keep your private download link,
            and get installers after fulfillment.
          </p>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-14 sm:px-6 lg:grid-cols-2">
          {PLANS.map((plan) => (
            <article
              key={plan.id}
              className={`flex flex-col rounded-xl border p-6 ${
                plan.featured
                  ? "border-brand-primary/50 bg-brand-primary/5"
                  : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <h2 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
                {plan.name}
              </h2>
              <p className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.03em]">
                {plan.price}
                <span className="ml-2 text-sm font-normal tracking-normal text-white/50">
                  {plan.cadence}
                </span>
              </p>
              <p className="mt-3 text-sm leading-6 text-white/60">
                {plan.blurb}
              </p>
              <ul className="mt-6 flex flex-1 flex-col gap-3">
                {plan.points.map((point) => (
                  <li key={point} className="flex gap-2 text-sm text-white/75">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-brand-secondary"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <a
                href={plan.href}
                className={`mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold no-underline ${
                  plan.featured
                    ? "bg-brand-primary text-brand-bg hover:opacity-90"
                    : "border border-white/20 text-brand-text hover:border-brand-secondary/60"
                } ${FOCUS}`}
              >
                {plan.cta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="font-brand-primary text-3xl font-semibold tracking-[-0.03em]">
            How buying works
          </h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-3">
            {[
              {
                title: "Checkout",
                body: "Download opens Polar checkout for Official Builds ($14.99 USD lifetime).",
              },
              {
                title: "Pay",
                body: "Complete Polar payment. You return to /download with ws_order_token and get the same link by email.",
              },
              {
                title: "Installers",
                body: "When the order is fulfilled, platform installers appear on that link only.",
              },
            ].map((step, index) => (
              <li key={step.title}>
                <p className="font-brand-primary text-sm tracking-[0.14em] text-brand-primary uppercase">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 font-brand-primary text-lg font-medium">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-white/60">{step.body}</p>
              </li>
            ))}
          </ol>
          <a
            href={DOWNLOAD_URL}
            className={`mt-10 inline-flex min-h-11 items-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
          >
            Buy Official Builds
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="font-brand-primary text-2xl font-semibold tracking-[-0.03em]">
            FAQ
          </h2>
          <dl className="mt-8 grid gap-8 sm:grid-cols-2">
            <div>
              <dt className="font-medium text-brand-text">
                Is the alarm locked behind paywall?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                No. Community includes the full local alarm under MIT. You can
                always build from source on{" "}
                <a
                  href={GITHUB_URL}
                  className="text-brand-secondary no-underline hover:underline"
                >
                  GitHub
                </a>
                .
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Lost my download link?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Check your receipt email — it includes the private{" "}
                <code className="text-white/70">
                  /download?ws_order_token=…
                </code>{" "}
                link. Still stuck? Contact support with the email you used at
                purchase.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Is Official Builds lifetime?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Yes. Pay once via Polar — no subscription. You keep lifetime
                access to your private download link, with binary updates
                through the 1.x line.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Why aren’t installers on GitHub Releases?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Source stays open. Packaged Official Builds ship only through
                the paid download page after fulfillment.
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
