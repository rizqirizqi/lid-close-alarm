import { useMemo, useState } from "react";
import { getLidAlarmApi } from "../lib/lidAlarm";
import type { LidClosePowerStatus } from "../types";

type OnboardingStep = "password" | "lid" | "protect";

interface OnboardingProps {
  initialStep?: OnboardingStep;
  lidClosePower: LidClosePowerStatus | null;
  onLidClosePowerChange: (status: LidClosePowerStatus) => void;
  onCompleted: () => void;
  onRefresh: () => Promise<void>;
}

function lidCloseActionLabel(kind: LidClosePowerStatus["sources"][number]["kind"]): string {
  switch (kind) {
    case "do_nothing":
      return "Do nothing";
    case "blank":
      return "Blank screen";
    case "lock":
      return "Lock";
    case "sleep":
      return "Sleep / Suspend";
    case "hibernate":
      return "Hibernate";
    case "shutdown":
      return "Shut down";
    case "logout":
      return "Log out";
    default:
      return "Unknown";
  }
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

const STEPS: { id: OnboardingStep; title: string; blurb: string }[] = [
  {
    id: "password",
    title: "Set a password",
    blurb: "This unlocks the alarm. It is separate from your OS login.",
  },
  {
    id: "lid",
    title: "Lid-close power setting",
    blurb: "If the laptop sleeps on lid close, the alarm may cut out.",
  },
  {
    id: "protect",
    title: "Turn protection on",
    blurb: "Arm the alarm and enable background autostart for login.",
  },
];

export function Onboarding({
  initialStep = "password",
  lidClosePower,
  onLidClosePowerChange,
  onCompleted,
  onRefresh,
}: OnboardingProps) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const stepIndex = STEPS.findIndex((item) => item.id === step);
  const lidNeedsAttention = Boolean(lidClosePower?.supported && lidClosePower.needsAttention);
  const lidIsReady =
    !lidClosePower?.supported ||
    (lidClosePower.checked && !lidClosePower.needsAttention);

  const progressLabel = useMemo(
    () => `Step ${stepIndex + 1} of ${STEPS.length}`,
    [stepIndex],
  );

  async function handleSkipSetup() {
    setIsBusy(true);
    setError(null);
    try {
      await getLidAlarmApi().completeOnboarding();
      onCompleted();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to skip onboarding"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSavePassword() {
    if (password.length < 4) {
      setError("Password must be at least 4 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setIsBusy(true);
    setError(null);
    setMessage(null);

    try {
      const api = getLidAlarmApi();
      await api.startDaemon();
      await api.setPassword({ new_password: password });
      setPassword("");
      setConfirmPassword("");
      setMessage("Password saved");
      await onRefresh();
      setStep("lid");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save password"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleFixLidClose() {
    setIsBusy(true);
    setError(null);
    setMessage(null);

    try {
      const result = await getLidAlarmApi().fixLidCloseToDoNothing();
      onLidClosePowerChange(result.status);
      if (result.ok) {
        setMessage(result.message);
      } else {
        setError(result.message);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update lid-close setting"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleOpenPowerSettings() {
    setIsBusy(true);
    setError(null);

    try {
      const result = await getLidAlarmApi().openLidClosePowerSettings();
      if (!result.ok) {
        setError(result.message);
      } else {
        setMessage(result.message);
      }
    } catch (err) {
      setError(getErrorMessage(err, "Failed to open power settings"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleRecheckLid() {
    setIsBusy(true);
    setError(null);

    try {
      const status = await getLidAlarmApi().getLidClosePowerStatus();
      onLidClosePowerChange(status);
      setMessage("Lid-close setting refreshed");
    } catch (err) {
      setError(getErrorMessage(err, "Failed to recheck lid-close setting"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleEnableProtection() {
    setIsBusy(true);
    setError(null);
    setMessage(null);

    try {
      const api = getLidAlarmApi();
      await api.startDaemon();
      const autostartResult = await api.ensureAutostart();
      await api.arm();
      await api.updateConfig({ enabled: true, volume: 1 });
      await api.completeOnboarding();
      await onRefresh();
      setMessage(
        autostartResult.ok
          ? "Protection is on. You’re ready."
          : `Protection is on, but autostart install failed: ${autostartResult.message}`,
      );
      onCompleted();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to turn on protection"));
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-white">
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl shadow-black/40 sm:p-8">
        <p className="text-xs font-medium tracking-[0.14em] text-indigo-300 uppercase">{progressLabel}</p>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">First-time setup</h1>
        <p className="mt-2 text-sm text-slate-400">
          Three quick steps so the alarm can keep sounding when the lid closes.
        </p>

        <ol className="mt-6 flex flex-col gap-2 sm:flex-row sm:gap-3" aria-label="Setup steps">
          {STEPS.map((item, index) => {
            const isCurrent = item.id === step;
            const isDone = index < stepIndex;
            return (
              <li
                key={item.id}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs ${
                  isCurrent
                    ? "border-indigo-500/50 bg-indigo-950/40 text-indigo-100"
                    : isDone
                      ? "border-emerald-500/30 bg-emerald-950/20 text-emerald-100"
                      : "border-slate-800 bg-slate-950/40 text-slate-500"
                }`}
              >
                <span className="font-medium">
                  {index + 1}. {item.title}
                </span>
              </li>
            );
          })}
        </ol>

        {error && (
          <div className="mt-5 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
            {message}
          </div>
        )}

        <section className="mt-6 space-y-4" aria-labelledby="onboarding-step-title">
          <div>
            <h2 id="onboarding-step-title" className="text-lg font-semibold">
              {STEPS[stepIndex]?.title}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{STEPS[stepIndex]?.blurb}</p>
          </div>

          {step === "password" && (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm text-slate-300">New password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  aria-label="New password"
                  autoFocus
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm text-slate-300">Confirm password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  aria-label="Confirm password"
                />
              </label>
              <button
                onClick={handleSavePassword}
                disabled={isBusy}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Save password and continue"
              >
                {isBusy ? "Saving..." : "Save and continue"}
              </button>
            </div>
          )}

          {step === "lid" && (
            <div className="space-y-4">
              {!lidClosePower?.supported ? (
                <p className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-300">
                  Automatic lid-close checks are not available on this platform yet. You can continue
                  and adjust power settings later from the Dashboard.
                </p>
              ) : lidIsReady ? (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-100">
                  {lidClosePower.summary}
                </p>
              ) : (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-3">
                  <p className="text-sm text-amber-100">{lidClosePower?.summary}</p>
                  {lidClosePower && lidClosePower.sources.length > 0 && (
                    <ul className="mt-3 space-y-1 text-sm text-amber-50/90">
                      {lidClosePower.sources.map((source) => (
                        <li key={`${source.source}-${source.label}`}>
                          {source.label}:{" "}
                          <span className="font-medium text-amber-50">
                            {lidCloseActionLabel(source.kind)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {lidNeedsAttention && lidClosePower?.canFix && (
                  <button
                    onClick={handleFixLidClose}
                    disabled={isBusy}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label="Set lid close action to do nothing"
                  >
                    {isBusy ? "Updating..." : "Set to Do nothing"}
                  </button>
                )}
                {lidClosePower?.settingsCommandAvailable && (
                  <button
                    onClick={handleOpenPowerSettings}
                    disabled={isBusy}
                    className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label="Open OS power settings"
                  >
                    Open Power Settings
                  </button>
                )}
                <button
                  onClick={handleRecheckLid}
                  disabled={isBusy}
                  className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Recheck lid close power setting"
                >
                  Recheck
                </button>
                <button
                  onClick={() => {
                    setError(null);
                    setMessage(null);
                    setStep("protect");
                  }}
                  disabled={isBusy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Continue to turn on protection"
                >
                  {lidNeedsAttention ? "Continue anyway" : "Continue"}
                </button>
              </div>

              {lidNeedsAttention && (
                <p className="text-xs text-amber-100/70">
                  Continuing with sleep-on-lid may stop the alarm when the laptop suspends.
                </p>
              )}
            </div>
          )}

          {step === "protect" && (
            <div className="space-y-4">
              <p className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-300">
                Leave the laptop open when you step away. If the lid closes, the alarm loops until you
                enter your password on the unlock overlay.
              </p>
              <button
                onClick={handleEnableProtection}
                disabled={isBusy}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Turn on protection and finish setup"
              >
                {isBusy ? "Turning on..." : "Turn on protection"}
              </button>
            </div>
          )}
        </section>

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            onClick={handleSkipSetup}
            disabled={isBusy}
            className="text-sm text-slate-500 hover:text-slate-300 disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Skip first-time setup"
          >
            Skip setup
          </button>
          {step !== "password" && (
            <button
              onClick={() => {
                setError(null);
                setMessage(null);
                setStep(step === "protect" ? "lid" : "password");
              }}
              disabled={isBusy}
              className="text-sm text-slate-400 hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
              aria-label="Go back to previous setup step"
            >
              Back
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
