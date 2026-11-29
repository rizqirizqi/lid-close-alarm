import { ArrowRight, BatteryWarning } from "lucide-react";
import { BrandFonts, FOCUS } from "../components/brand-fonts";
import { DOWNLOAD_URL, GITHUB_URL } from "../components/site";

const SETUP_STEPS = [
  {
    title: "Start the app",
    body: "Open Lid Close Alarm after install. On macOS, prefer double-clicking “Install Lid Close Alarm” in the DMG (copies to Applications, clears quarantine, and launches). If Gatekeeper still blocks, use System Settings → Privacy & Security → Open Anyway. Use the Service tab if you want it to start automatically in the background.",
  },
  {
    title: "Set a password",
    body: "Open Security and create your Lid Close Alarm password. This is what disarms the alarm — not your OS login.",
  },
  {
    title: "Turn protection on",
    body: "Open Dashboard and switch protection On. Leave the laptop open when you step away.",
  },
  {
    title: "Close the lid to verify",
    body: "The alarm loops until you enter the password on the unlock overlay. Opening the lid does not stop it.",
  },
] as const;

const POWER_ROWS = [
  {
    os: "Linux (GNOME/KDE)",
    action: "Do nothing (or suspend with delay)",
  },
  {
    os: "Windows",
    action: "Do nothing (battery and plugged in)",
  },
  {
    os: "macOS",
    action: "Prevent sleep where possible; pmset if needed",
  },
] as const;

export default function Page() {
  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />

      <section className="relative isolate overflow-hidden border-b border-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(245,158,11,0.12),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(56,189,248,0.08),transparent_50%)]"
        />
        <div className="relative mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6 lg:pt-20">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            After install
          </p>
          <h1 className="mt-4 font-brand-primary text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
            First-time setup
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-7 text-white/65">
            Get protection armed in a few minutes. Then check power settings so
            the alarm can keep sounding if the lid closes.
          </p>
        </div>
      </section>

      <section
        id="first-time"
        className="scroll-mt-24 border-b border-white/10"
        aria-labelledby="first-time-heading"
      >
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-20">
          <h2
            id="first-time-heading"
            className="font-brand-primary text-2xl font-semibold tracking-[-0.03em] sm:text-3xl"
          >
            Steps
          </h2>
          <p className="mt-3 text-white/60">
            Same flow whether you use Official Builds or build from source.
          </p>
          <ol className="mt-10 flex flex-col gap-8">
            {SETUP_STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-5">
                <p
                  className="font-brand-primary w-10 shrink-0 text-sm tracking-[0.14em] text-brand-primary uppercase"
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, "0")}
                </p>
                <div>
                  <h3 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
                    <span className="sr-only">Step {index + 1}. </span>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-white/60">
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        id="power"
        className="scroll-mt-24 border-b border-white/10"
        aria-labelledby="power-heading"
      >
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="flex items-start gap-3">
            <BatteryWarning
              className="mt-1 size-6 shrink-0 text-brand-primary"
              aria-hidden="true"
            />
            <div>
              <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
                Important
              </p>
              <h2
                id="power-heading"
                className="mt-2 font-brand-primary text-2xl font-semibold tracking-[-0.03em] sm:text-3xl"
              >
                Power settings
              </h2>
            </div>
          </div>
          <p className="mt-4 text-white/60">
            If the laptop sleeps immediately on lid close, sound may cut out.
            While alarming, Lid Close Alarm tries to keep the machine awake —
            but aggressive power policies can still win. Set lid-close to{" "}
            <strong className="font-medium text-brand-text">Do nothing</strong>{" "}
            for best results.
          </p>

          <div className="mt-10 overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <caption className="sr-only">
                Recommended lid-close action by operating system
              </caption>
              <thead className="border-b border-white/10 bg-white/[0.03]">
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 font-brand-primary font-medium tracking-[-0.02em] text-brand-text"
                  >
                    OS
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 font-brand-primary font-medium tracking-[-0.02em] text-brand-text"
                  >
                    Recommended lid-close action
                  </th>
                </tr>
              </thead>
              <tbody>
                {POWER_ROWS.map((row) => (
                  <tr
                    key={row.os}
                    className="border-b border-white/10 last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3.5 font-medium text-brand-text"
                    >
                      {row.os}
                    </th>
                    <td className="px-4 py-3.5 text-white/65">{row.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-6 text-sm leading-6 text-white/50">
            Forgot the password? Use Reset With Admin Approval in Security
            (sudo/admin prompt). That clears the password and turns protection
            off.
          </p>
        </div>
      </section>

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-20">
          <h2 className="font-brand-primary text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">
            Ready to install?
          </h2>
          <p className="mt-3 max-w-xl text-white/60">
            Get Official Builds, or clone the repo and build from source.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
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
              View on GitHub
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
