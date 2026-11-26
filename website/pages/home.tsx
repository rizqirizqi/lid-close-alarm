import {
  ArrowRight,
  Github,
  Lock,
  MonitorSmartphone,
  Siren,
} from "lucide-react";
import {
  DOWNLOAD_URL,
  GITHUB_URL,
  SITE_NAME,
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
      <PricingTeaser />
      <Close />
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
          <p className="rise font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            {SITE_NAME}
          </p>
          <h1 className="rise mt-4 font-brand-primary text-4xl leading-[1.05] font-semibold tracking-[-0.04em] [animation-delay:70ms] sm:text-5xl lg:text-[3.4rem]">
            {TAGLINE}
          </h1>
          <p className="rise mt-5 max-w-md text-base leading-7 text-white/65 [animation-delay:120ms] sm:text-lg">
            Leave your laptop. If someone closes the lid, it screams — until{" "}
            <em className="not-italic text-brand-text">you</em> unlock it. Open
            source. Local. Linux, Windows, and macOS.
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
      body: "A looping full-volume alarm starts. Sleep is inhibited so the siren can keep going.",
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
      body: "Opening the lid does not disarm. We inhibit sleep and keep the siren looping.",
    },
    {
      icon: Lock,
      title: "Password-gated disarm",
      body: "Fullscreen unlock UI with an Argon2id hash stored only on your machine.",
    },
    {
      icon: MonitorSmartphone,
      title: "Linux, Windows, and macOS",
      body: "Same product across platforms. Linux is first-class, not an afterthought.",
    },
  ];

  return (
    <section id="why" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 className="font-brand-primary text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          Built different on purpose
        </h2>
        <p className="mt-3 max-w-2xl text-white/60">
          Most lid alarms are Mac-only or go quiet once the lid shuts. This one
          doesn’t.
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

function PricingTeaser() {
  return (
    <section id="pricing" className="scroll-mt-24 border-b border-white/10">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 className="font-brand-primary text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          Free to build. Pay for signed installs.
        </h2>
        <p className="mt-3 max-w-2xl text-white/60">
          Source is MIT on GitHub if you want to build it yourself. Official
          Builds are a lifetime{" "}
          <strong className="font-medium text-brand-text">$14.99 USD</strong>{" "}
          purchase via Polar — pay once, keep your download link, and unlock
          installers after fulfillment. Buying also supports this project.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={DOWNLOAD_URL}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brand-primary px-5 text-sm font-semibold text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
          >
            Buy Official Builds
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
          <a
            href="/pricing"
            className={`inline-flex min-h-11 items-center justify-center rounded-md border border-white/20 px-5 text-sm font-medium text-brand-text no-underline hover:border-brand-secondary/60 ${FOCUS}`}
          >
            See pricing
          </a>
        </div>
      </div>
    </section>
  );
}

function Close() {
  return (
    <section className="border-b border-white/10">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-24">
        <h2 className="font-brand-primary max-w-3xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
          A loud deterrent — not Find My.
        </h2>
        <p className="mt-4 max-w-2xl text-white/60">
          Use disk encryption and platform recovery tools for stolen machines.
          Lid Close Alarm makes the grab awkward and loud when you step away for
          a minute.
        </p>
        <a
          href={DOWNLOAD_URL}
          className={`mt-8 inline-flex min-h-11 items-center gap-2 rounded-md border border-brand-primary/50 px-5 text-sm font-medium text-brand-primary no-underline hover:bg-brand-primary/10 ${FOCUS}`}
        >
          Download Official Builds
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
