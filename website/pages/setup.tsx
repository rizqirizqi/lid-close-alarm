import { BatteryWarning } from "lucide-react";
import { BrandFonts } from "../components/brand-fonts";

const SETUP_STEPS = [
  {
    id: "start",
    title: "Start the app",
    body: "Open Lid Close Alarm after install. Use the Service tab if you want it to start automatically in the background.",
  },
  {
    id: "password",
    title: "Set a password",
    body: "Open Security and create your Lid Close Alarm password. This is what disarms the alarm — not your OS login.",
  },
  {
    id: "power",
    title: "Lid-close power setting",
    body: "If the laptop sleeps on lid close, the alarm may cut out. Set lid-close to Do nothing so the alarm can keep sounding.",
  },
  {
    id: "protect",
    title: "Turn protection on",
    body: "Open Dashboard and switch protection On. Leave the laptop open when you step away.",
  },
  {
    id: "verify",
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
    action: "Coming soon",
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
            Same flow as in-app onboarding: set a password, fix lid-close power
            settings, then arm protection. On Windows, also check Smart App
            Control if the app is blocked.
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
            Arm protection in a few minutes after you install Official Builds.
          </p>
          <ol className="mt-10 flex flex-col gap-8">
            {SETUP_STEPS.map((step, index) => (
              <li
                key={step.id}
                id={step.id === "power" ? "power" : undefined}
                className={`flex gap-5 ${step.id === "power" ? "scroll-mt-24" : ""}`}
              >
                <p
                  className="font-brand-primary w-10 shrink-0 text-sm tracking-[0.14em] text-brand-primary uppercase"
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, "0")}
                </p>
                <div className="min-w-0 flex-1">
                  <h3 className="font-brand-primary text-xl font-medium tracking-[-0.02em]">
                    <span className="sr-only">Step {index + 1}. </span>
                    {step.id === "power" ? (
                      <span className="inline-flex items-center gap-2">
                        <BatteryWarning
                          className="size-5 shrink-0 text-brand-primary"
                          aria-hidden="true"
                        />
                        {step.title}
                      </span>
                    ) : (
                      step.title
                    )}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-white/60">
                    {step.body}
                  </p>
                  {step.id === "power" ? (
                    <>
                      <p className="mt-3 text-sm leading-6 text-white/50">
                        While alarming, Lid Close Alarm tries to keep the
                        machine awake — but aggressive power policies can still
                        win. Set lid-close to{" "}
                        <strong className="font-medium text-brand-text">
                          Do nothing
                        </strong>{" "}
                        for best results.
                      </p>
                      <div className="mt-6 overflow-x-auto rounded-xl border border-white/10">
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
                                <td className="px-4 py-3.5 text-white/65">
                                  {row.action}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-10 text-sm leading-6 text-white/50">
            Forgot the password? Use Reset With Admin Approval in Security
            (sudo/admin prompt). That clears the password and turns protection
            off.
          </p>
        </div>
      </section>

      <section
        id="windows"
        className="scroll-mt-24 border-b border-white/10"
        aria-labelledby="windows-heading"
      >
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:py-20">
          <p className="font-brand-primary text-sm tracking-[0.08em] text-brand-primary uppercase">
            Windows
          </p>
          <h2
            id="windows-heading"
            className="mt-2 font-brand-primary text-2xl font-semibold tracking-[-0.03em] sm:text-3xl"
          >
            Smart App Control blocked the app?
          </h2>
          <p className="mt-4 text-white/60">
            Official Windows builds are unsigned. If Windows shows “Smart App
            Control blocked an app that may be unsafe” for{" "}
            <span className="font-mono text-sm text-white/75">
              Lid Close Alarm.exe
            </span>
            , turn Smart App Control off, then install or run the app again.
          </p>
          <ol className="mt-8 flex flex-col gap-5 text-sm leading-6 text-white/65">
            <li className="flex gap-4">
              <span
                className="font-brand-primary w-8 shrink-0 tracking-[0.08em] text-brand-primary uppercase"
                aria-hidden="true"
              >
                01
              </span>
              <span>
                Open{" "}
                <strong className="font-medium text-brand-text">
                  Windows Security
                </strong>{" "}
                →{" "}
                <strong className="font-medium text-brand-text">
                  App &amp; browser control
                </strong>{" "}
                →{" "}
                <strong className="font-medium text-brand-text">
                  Smart App Control settings
                </strong>
                .
              </span>
            </li>
            <li className="flex gap-4">
              <span
                className="font-brand-primary w-8 shrink-0 tracking-[0.08em] text-brand-primary uppercase"
                aria-hidden="true"
              >
                02
              </span>
              <span>
                Set Smart App Control to{" "}
                <strong className="font-medium text-brand-text">Off</strong>.
              </span>
            </li>
            <li className="flex gap-4">
              <span
                className="font-brand-primary w-8 shrink-0 tracking-[0.08em] text-brand-primary uppercase"
                aria-hidden="true"
              >
                03
              </span>
              <span>Reinstall or launch Lid Close Alarm again.</span>
            </li>
          </ol>
          <p className="mt-6 text-sm leading-6 text-white/50">
            Turning Smart App Control Off is usually permanent unless you reset
            Windows. There is no “Allow this app” option for unsigned
            installers.
          </p>
        </div>
      </section>
    </main>
  );
}
