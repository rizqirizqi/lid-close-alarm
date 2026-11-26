import { ArrowRight, Check } from "lucide-react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import { DOWNLOAD_URL, GITHUB_URL, OFFICIAL_PLAN } from "../components/site";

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
            Pay for convenience. Source stays open.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-white/65">
            Official Builds are a lifetime USD purchase via Polar — pay once,
            keep your private download link, and get installers after
            fulfillment. Purchases also help support this project. Prefer to
            compile yourself? The app is MIT on{" "}
            <a
              href={GITHUB_URL}
              className="text-brand-secondary no-underline hover:underline"
            >
              GitHub
            </a>
            .
          </p>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
          <article className="flex flex-col rounded-xl border border-brand-primary/50 bg-brand-primary/5 p-6">
            <h2 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
              {OFFICIAL_PLAN.name}
            </h2>
            <p className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.03em]">
              {OFFICIAL_PLAN.price}
              <span className="ml-2 text-sm font-normal tracking-normal text-white/50">
                {OFFICIAL_PLAN.cadence}
              </span>
            </p>
            <p className="mt-3 text-sm leading-6 text-white/60">
              {OFFICIAL_PLAN.blurb}
            </p>
            <ul className="mt-6 flex flex-1 flex-col gap-3">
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
            <a
              href={OFFICIAL_PLAN.href}
              className={`mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-primary px-4 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
            >
              {OFFICIAL_PLAN.cta}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </article>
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
                body: "Complete Polar payment. You return to your private download page and get the same link by email.",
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
                Do I have to pay to use it?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                No. The project is open source (MIT). You can always build from
                source on{" "}
                <a
                  href={GITHUB_URL}
                  className="text-brand-secondary no-underline hover:underline"
                >
                  GitHub
                </a>
                . Official Builds are optional convenience.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Lost my download link?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Check your receipt email — it includes your private download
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
