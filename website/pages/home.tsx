import {
  ArrowRight,
  Check,
  Github,
  Lock,
  MonitorSmartphone,
  Siren,
} from "lucide-react";
import {
  CHECKOUT_URL,
  DOWNLOAD_URL,
  GITHUB_URL,
  OFFICIAL_PLAN,
  SETUP_URL,
  TAGLINE,
} from "../components/site";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary";

export default function Page() {
  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Source+Sans+3:wght@400;500;600&display=swap"
      />
      <style>{`
        #ws-header, #ws-body, #ws-footer, button, summary {
          font-family: "Source Sans 3", ui-sans-serif, sans-serif;
        }
        .font-brand-primary, h1, h2, h3 {
          font-family: "Space Grotesk", ui-sans-serif, sans-serif;
        }
        @keyframes rise {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: none; }
        }
        @keyframes pulse-dot {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.55; transform: scale(0.85); }
        }
        .rise { animation: rise 0.65s cubic-bezier(0.16, 1, 0.3, 1) both; }
        .pulse-dot { animation: pulse-dot 2.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .rise, .pulse-dot { animation: none; }
        }
        ::selection { background: rgba(245, 158, 11, 0.35); color: #fff; }
      `}</style>

      <Hero />
      <HowItWorks />
      <WhyUs />
      <GetBuilds />
    </main>
  );
}

function Hero() {
  return (
    <section className="relative isolate overflow-hidden border-b border-white/10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(56,189,248,0.1),transparent_50%)]"
      />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pt-16 pb-16 sm:px-6 lg:grid-cols-12 lg:items-end lg:gap-12 lg:pt-24 lg:pb-20">
        <div className="lg:col-span-5">
          <h1 className="rise mt-4 font-brand-primary text-4xl leading-[1.05] font-semibold tracking-[-0.04em] [animation-delay:70ms] sm:text-5xl lg:text-[3.4rem]">
            {TAGLINE}
          </h1>
          <p className="rise mt-5 max-w-md text-base leading-7 text-white/65 [animation-delay:120ms] sm:text-lg">
            For anyone who leaves a laptop open at cafés, libraries, coworking
            spaces, and public places to take a break for the toilet, a coffee,
            or a two-minute walk away.
          </p>
          <div className="rise mt-8 flex flex-col gap-3 sm:flex-row [animation-delay:170ms]">
            <a
              href={DOWNLOAD_URL}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline transition-opacity hover:opacity-90 ${FOCUS}`}
            >
              Download
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <a
              href={GITHUB_URL}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-white/20 px-5 text-sm font-medium text-brand-text no-underline transition-colors hover:border-brand-secondary/60 ${FOCUS}`}
            >
              <Github className="size-4" aria-hidden="true" />
              Star on GitHub
            </a>
          </div>
        </div>

        <figure className="rise lg:col-span-7 [animation-delay:200ms]">
          <div className="overflow-hidden rounded-xl border border-white/15 bg-[#070C16] shadow-[0_28px_80px_rgba(0,0,0,0.45)]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <p className="font-brand-primary text-[11px] tracking-[0.16em] text-brand-secondary uppercase">
                Live deterrent
              </p>
              <span className="inline-flex items-center gap-2 text-xs text-brand-primary">
                <span
                  aria-hidden="true"
                  className="pulse-dot size-2 rounded-full bg-brand-primary"
                />
                Armed
              </span>
            </div>
            <img
              src="/assets/demo.gif"
              alt="Demo: protection armed, then alarming, then password unlock"
              className="aspect-[16/9] w-full object-cover object-top"
            />
          </div>
        </figure>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      title: "Arm protection",
      body: "Set a password, turn protection on, and leave your laptop open at the café or desk.",
    },
    {
      title: "Lid closes → alarm",
      body: "A looping full-volume alarm starts and keeps going so a quiet grab stays loud.",
    },
    {
      title: "Only your password stops it",
      body: "Opening the lid does not disarm. Enter the password on the fullscreen unlock overlay.",
    },
  ];

  return (
    <section id="how" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 className="font-brand-primary text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          How it works
        </h2>
        <p className="mt-3 max-w-2xl text-white/60">
          Three steps. No account. No cloud required for the core alarm.
        </p>
        <ol className="mt-12 grid gap-8 sm:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step.title}>
              <p className="font-brand-primary text-sm tracking-[0.14em] text-brand-primary uppercase">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-3 font-brand-primary text-xl font-medium tracking-[-0.02em]">
                {step.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-white/60">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function WhyUs() {
  const points = [
    {
      icon: Siren,
      title: "Alarm keeps going with the lid closed",
      body: "Opening the lid does not disarm. The alarm keeps going so a quiet grab stays loud.",
    },
    {
      icon: Lock,
      title: "Only your password stops it",
      body: "Unlock on a fullscreen screen. Your password stays on this computer — nothing is sent to the cloud.",
    },
    {
      icon: MonitorSmartphone,
      title: "Linux and Windows (macOS soon)",
      body: "Same product across platforms. Linux is first-class, not an afterthought. macOS Official Builds are coming soon.",
    },
  ];

  return (
    <section id="why" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 className="font-brand-primary text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          Built for those two minutes away
        </h2>
        <p className="mt-3 max-w-2xl text-white/60">
          That quiet worry when you leave the table — this keeps a closed-lid
          grab from staying silent.
        </p>
        <ul className="mt-12 grid gap-10 sm:grid-cols-3">
          {points.map((point) => (
            <li key={point.title}>
              <point.icon
                className="size-6 text-brand-secondary"
                aria-hidden="true"
              />
              <h3 className="mt-4 font-brand-primary text-lg font-medium tracking-[-0.02em]">
                {point.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-white/60">
                {point.body}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            {
              src: "/assets/dashboard-protected.jpg",
              alt: "Protected dashboard",
            },
            {
              src: "/assets/dashboard-alarming.jpg",
              alt: "Alarming dashboard",
            },
            {
              src: "/assets/unlock-overlay.jpg",
              alt: "Password unlock overlay",
            },
          ].map((shot) => (
            <img
              key={shot.src}
              src={shot.src}
              alt={shot.alt}
              className="aspect-[16/10] w-full rounded-lg border border-white/10 object-cover object-top"
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function GetBuilds() {
  return (
    <>
      <section id="pricing" className="scroll-mt-24 border-b border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center px-4 py-20 text-center sm:px-6 lg:py-24">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            Pricing
          </p>
          <h2 className="mt-4 max-w-3xl font-brand-primary text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            Get Official Builds. Protect the open laptop.
          </h2>
          <p className="mt-4 max-w-2xl text-white/60">
            A one-time lifetime purchase for ready-to-run apps. Buying also
            helps keep this project going.
          </p>

          <div
            className="mt-10 grid w-full max-w-xl grid-cols-[1fr_auto_1fr] items-center gap-3 text-left sm:gap-5"
            aria-label="Cost of losing a laptop versus this app"
          >
            <div className="rounded-lg border border-white/10 bg-white/[0.03] px-4 py-4 sm:px-5">
              <p className="text-[11px] tracking-[0.12em] text-white/45 uppercase">
                Lose a laptop
              </p>
              <p className="mt-2 font-brand-primary text-2xl font-semibold tracking-[-0.03em] text-white/35 line-through decoration-white/25 sm:text-3xl">
                $1,000+
              </p>
              <p className="mt-1 text-xs leading-5 text-white/40">
                Hardware, data, and a bad day
              </p>
            </div>
            <p className="font-brand-primary text-xs tracking-[0.14em] text-brand-primary uppercase">
              vs
            </p>
            <div className="rounded-lg border border-brand-primary/45 bg-brand-primary/10 px-4 py-4 sm:px-5">
              <p className="text-[11px] tracking-[0.12em] text-brand-primary uppercase">
                This app
              </p>
              <p className="mt-2 font-brand-primary text-2xl font-semibold tracking-[-0.03em] text-brand-primary sm:text-3xl">
                {OFFICIAL_PLAN.price}
              </p>
              <p className="mt-1 text-xs leading-5 text-white/55">
                Loud deterrent. Pay once.
              </p>
            </div>
          </div>
          <p className="mt-4 max-w-xl text-sm text-white/50">
            A stolen laptop costs roughly{" "}
            <span className="text-white/75">70× more</span> — before you count
            the files and the headache.
          </p>

          <article className="mt-10 w-full max-w-xl rounded-xl border border-brand-primary/50 bg-brand-primary/5 p-6 text-left">
            <h3 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
              {OFFICIAL_PLAN.name}
            </h3>
            <p className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.03em]">
              {OFFICIAL_PLAN.price}
              <span className="ml-2 text-sm font-normal tracking-normal text-white/50">
                {OFFICIAL_PLAN.cadence}
              </span>
            </p>
            <p className="mt-3 text-sm leading-6 text-white/60">
              {OFFICIAL_PLAN.blurb}
            </p>
            <ul className="mt-6 flex flex-col gap-3">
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
              href={CHECKOUT_URL}
              className={`mt-8 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-brand-primary px-4 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
            >
              {OFFICIAL_PLAN.cta}
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </article>

          <p className="mt-6 max-w-xl text-sm text-white/50">
            Prefer to DIY? The project is open source on{" "}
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
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="font-brand-primary text-2xl font-semibold tracking-[-0.03em]">
            FAQ
          </h2>
          <dl className="mt-8 grid gap-8 sm:grid-cols-2">
            <div>
              <dt className="font-medium text-brand-text">
                Does opening the lid stop the alarm?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                No. The alarm keeps going with the lid closed or open. Only your
                Lid Close Alarm password on the unlock screen turns it off.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Lost my download link?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Check your receipt email. Still stuck? Contact support with the
                email you used at purchase.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Is Official Builds lifetime?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Yes. Pay once — no subscription. Keep your private download link
                and get included updates.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Why isn’t this a free download on GitHub?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                The code stays open. Ready-to-run Official Builds are the paid
                option that also helps fund the project.
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Will it work if my laptop suspends on lid close?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Maybe not reliably. Set lid-close to Do nothing — see{" "}
                <a
                  href={SETUP_URL}
                  className="text-brand-secondary no-underline hover:underline"
                >
                  first-time setup and power settings
                </a>
                .
              </dd>
            </div>
            <div>
              <dt className="font-medium text-brand-text">
                Windows says Smart App Control blocked the app?
              </dt>
              <dd className="mt-2 text-sm leading-6 text-white/60">
                Official Windows builds are unsigned. Turn Smart App Control Off
                in Windows Security, then run the installer again — see{" "}
                <a
                  href={`${SETUP_URL}#windows`}
                  className="text-brand-secondary no-underline hover:underline"
                >
                  Windows setup
                </a>
                .
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
          <h2 className="font-brand-primary max-w-3xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
            Ready when you are.
          </h2>
          <p className="mt-4 max-w-2xl text-white/60">
            Official Builds —{" "}
            <strong className="font-medium text-brand-text">$14.99 USD</strong>{" "}
            lifetime. One checkout, then your private download link.
          </p>
          <a
            href={CHECKOUT_URL}
            className={`mt-8 inline-flex min-h-11 items-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
          >
            {OFFICIAL_PLAN.cta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        </div>
      </section>
    </>
  );
}
