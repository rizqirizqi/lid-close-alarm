import { useCallback, useEffect, useState } from "react";
import { ProtectionHero } from "./components/ProtectionHero";
import { getLidAlarmApi, isElectronApp } from "./lib/lidAlarm";
import type { AutostartStatus, DaemonStatus, PublicConfig } from "./types";

type Tab = "dashboard" | "security" | "behavior" | "service";

function isArmedState(state: DaemonStatus["state"] | undefined): boolean {
  return state === "armed" || state === "cooldown" || state === "alarming";
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) {
    return fallback;
  }

  if (error.message.includes("Incorrect password")) {
    return "Incorrect password";
  }

  return error.message || fallback;
}

function normalizePublicConfig(config: PublicConfig): PublicConfig {
  const percent = Number(config.override_volume_percent);

  return {
    ...config,
    override_system_volume: config.override_system_volume ?? true,
    override_volume_percent: Number.isFinite(percent)
      ? Math.min(100, Math.max(1, Math.round(percent)))
      : 100,
  };
}

export default function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [status, setStatus] = useState<DaemonStatus | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [disarmPassword, setDisarmPassword] = useState("");
  const [isDisarmConfirming, setIsDisarmConfirming] = useState(false);
  const [isResetConfirming, setIsResetConfirming] = useState(false);
  const [isResetBusy, setIsResetBusy] = useState(false);
  const [autostart, setAutostart] = useState<AutostartStatus | null>(null);
  const [isServiceBusy, setIsServiceBusy] = useState(false);

  const [electronReady, setElectronReady] = useState(isElectronApp());

  const isArmed = Boolean(config?.enabled) && isArmedState(status?.state);

  const refresh = useCallback(async () => {
    if (!isElectronApp()) {
      setElectronReady(false);
      setError("Run this app with Electron: npm run electron:dev");
      return;
    }

    setElectronReady(true);
    const api = getLidAlarmApi();

    try {
      const [nextStatus, nextConfig, nextAutostart] = await Promise.all([
        api.getStatus(),
        api.getConfig(),
        api.getAutostartStatus(),
      ]);
      setStatus(nextStatus);
      setConfig(normalizePublicConfig(nextConfig));
      setAutostart(nextAutostart);
      setError(null);
    } catch (err) {
      setStatus(null);
      setError(getErrorMessage(err, "Failed to connect to daemon"));
      try {
        setAutostart(await api.getAutostartStatus());
      } catch {
        setAutostart(null);
      }
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  async function handleProtectionToggle() {
    if (!config?.password_is_set) {
      setError("Set a password before turning on protection");
      setTab("security");
      return;
    }

    setIsBusy(true);
    setError(null);

    try {
      const api = getLidAlarmApi();

      if (isArmed) {
        setIsDisarmConfirming(true);
        setMessage(null);
      } else {
        await api.startDaemon();
        const autostartResult = await api.ensureAutostart();
        await api.arm();
        await api.updateConfig({ enabled: true, volume: 1 });
        setMessage(
          autostartResult.ok
            ? "Protection turned on. Autostart is enabled for login."
            : `Protection turned on, but autostart install failed: ${autostartResult.message}`,
        );
      }

      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to update protection"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleDisarmProtection() {
    if (!disarmPassword) {
      setError("Enter your password to turn off protection");
      return;
    }

    setIsBusy(true);
    setError(null);
    setMessage(null);

    try {
      const api = getLidAlarmApi();
      await api.disableProtection({ password: disarmPassword });
      setDisarmPassword("");
      setIsDisarmConfirming(false);
      setMessage("Protection turned off");
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to turn off protection"));
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSaveConfig(partial: Partial<PublicConfig>) {
    await getLidAlarmApi().startDaemon();
    await getLidAlarmApi().updateConfig(partial);
    setMessage("Settings saved");
    await refresh();
  }

  async function handleSetPassword() {
    if (newPassword.length < 4) {
      setError("Password must be at least 4 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    await getLidAlarmApi().startDaemon();
    await getLidAlarmApi().setPassword({
      current_password: currentPassword || undefined,
      new_password: newPassword,
    });
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage("Password updated");
    await refresh();
  }

  async function handleAdminPasswordReset() {
    setIsResetBusy(true);
    setError(null);
    setMessage(null);

    try {
      await getLidAlarmApi().resetPasswordWithAdmin();
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setIsResetConfirming(false);
      setMessage("Password reset complete. Protection is now turned off until you set a new password.");
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err, "Failed to reset password"));
    } finally {
      setIsResetBusy(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "dashboard", label: "Dashboard" },
    { id: "security", label: "Security" },
    { id: "behavior", label: "Behavior" },
    { id: "service", label: "Service" },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Lid Close Alarm</h1>
            <p className="text-sm text-slate-400">Step away from your laptop. Alarm screams if the lid closes.</p>
          </div>
          <button
            onClick={handleProtectionToggle}
            disabled={isBusy || status?.state === "alarming"}
            className={`rounded-lg px-5 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${
              isArmed
                ? "bg-slate-700 hover:bg-slate-600"
                : "bg-indigo-600 hover:bg-indigo-500"
            }`}
            aria-label={isArmed ? "Turn off protection" : "Turn on protection"}
          >
            {isBusy ? "Updating..." : isArmed ? "Turn Off" : "Turn On"}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-[220px_1fr] gap-0">
        <nav className="border-r border-slate-800 p-4">
          {tabs.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`mb-2 block w-full rounded-lg px-3 py-2 text-left text-sm ${
                tab === item.id ? "bg-indigo-600" : "hover:bg-slate-900"
              }`}
              aria-label={`Open ${item.label}`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <main className="p-6">
          {!electronReady && (
            <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
              This UI must run inside Electron. From the <code className="rounded bg-black/30 px-1">app</code> folder run:{" "}
              <code className="rounded bg-black/30 px-1">npm run electron:dev</code>
            </div>
          )}
          {error && <div className="mb-4 rounded-lg border border-red-500/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">{error}</div>}
          {message && <div className="mb-4 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">{message}</div>}
          {isDisarmConfirming && (
            <div className="mb-4 max-w-lg rounded-xl border border-slate-700 bg-slate-900/80 p-4">
              <h2 className="text-lg font-semibold">Turn Off Protection</h2>
              <p className="mt-2 text-sm text-slate-300">Enter your password to turn off protection and disarm the alarm flow safely.</p>
              <input
                type="password"
                value={disarmPassword}
                onChange={(e) => setDisarmPassword(e.target.value)}
                placeholder="Password"
                className="mt-4 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                aria-label="Password to turn off protection"
              />
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  onClick={handleDisarmProtection}
                  disabled={isBusy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Confirm password and turn off protection"
                >
                  {isBusy ? "Verifying..." : "Turn Off Protection"}
                </button>
                <button
                  onClick={() => {
                    setDisarmPassword("");
                    setIsDisarmConfirming(false);
                    setError(null);
                  }}
                  disabled={isBusy}
                  className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Cancel turning off protection"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {tab === "dashboard" && (
            <section className="space-y-6">
              <ProtectionHero status={status} />

              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    await getLidAlarmApi().startDaemon();
                    await getLidAlarmApi().testAlarm();
                  }}
                  className="rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                  aria-label="Test alarm"
                >
                  Test Alarm
                </button>
                <button
                  onClick={async () => {
                    await getLidAlarmApi().startDaemon();
                    await getLidAlarmApi().simulateLidClose();
                  }}
                  className="rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                  aria-label="Simulate lid close"
                >
                  Simulate Lid Close
                </button>
              </div>

              {!config?.password_is_set && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
                  Set a password in Security before turning on protection. The alarm loops until the password is entered.
                </p>
              )}
            </section>
          )}

          {tab === "security" && (
            <section className="max-w-lg space-y-4">
              <h2 className="text-xl font-semibold">Password</h2>
              {config?.password_is_set && (
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                  aria-label="Current password"
                />
              )}
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                aria-label="New password"
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm password"
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2"
                aria-label="Confirm password"
              />
              <button onClick={handleSetPassword} className="rounded-lg bg-indigo-600 px-4 py-2 hover:bg-indigo-500" aria-label="Save password">
                Save Password
              </button>

              {config?.password_is_set && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4">
                  <h3 className="text-sm font-semibold text-amber-100">Forgot password?</h3>
                  <p className="mt-2 text-sm text-amber-100/80">
                    You can do a destructive reset with sudo/admin approval. This clears the saved password and turns protection off until
                    you set a new password.
                  </p>

                  {!isResetConfirming ? (
                    <button
                      onClick={() => setIsResetConfirming(true)}
                      className="mt-4 rounded-lg border border-amber-400/40 px-4 py-2 text-sm text-amber-100 hover:bg-amber-500/10"
                      aria-label="Start admin password reset"
                    >
                      Reset With Admin Approval
                    </button>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <p className="text-sm text-amber-50">
                        Confirm this only if you no longer know the current password. Your operating system will ask for administrator
                        approval before the reset proceeds.
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          onClick={handleAdminPasswordReset}
                          disabled={isResetBusy}
                          className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
                          aria-label="Confirm destructive admin password reset"
                        >
                          {isResetBusy ? "Waiting for Admin Approval..." : "Confirm Destructive Reset"}
                        </button>
                        <button
                          onClick={() => setIsResetConfirming(false)}
                          disabled={isResetBusy}
                          className="rounded-lg bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                          aria-label="Cancel admin password reset"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {tab === "behavior" && config && (
            <section className="max-w-lg space-y-4">
              <h2 className="text-xl font-semibold">Behavior</h2>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={config.skip_when_docked}
                  onChange={(e) => handleSaveConfig({ skip_when_docked: e.target.checked })}
                  aria-label="Skip alarm when docked"
                />
                <span>Skip alarm when docked / clamshell with external display</span>
              </label>
              <div className="space-y-3">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={config.override_system_volume}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setConfig({ ...config, override_system_volume: checked });
                      void handleSaveConfig({ override_system_volume: checked });
                    }}
                    aria-label="Override system volume when alarming"
                  />
                  <span>
                    <span className="block">Override system volume when alarming</span>
                    <span className="mt-1 block text-sm text-slate-400">
                      Alarm always unmutes and blocks mute while sounding. When enabled, also locks output to the level below (re-applies if changed), then restores your previous volume and mute state when the alarm stops.
                    </span>
                  </span>
                </label>
                <label className={`block space-y-2 pl-7 ${config.override_system_volume ? "" : "opacity-50"}`}>
                  <span className="flex items-center justify-between text-sm">
                    <span>Override volume</span>
                    <span className="tabular-nums text-slate-300">{config.override_volume_percent}%</span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    step={1}
                    value={config.override_volume_percent}
                    disabled={!config.override_system_volume}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        override_volume_percent: Number(e.target.value),
                      })
                    }
                    onMouseUp={(e) =>
                      void handleSaveConfig({
                        override_volume_percent: Number((e.target as HTMLInputElement).value),
                      })
                    }
                    onTouchEnd={(e) =>
                      void handleSaveConfig({
                        override_volume_percent: Number((e.target as HTMLInputElement).value),
                      })
                    }
                    onKeyUp={(e) => {
                      if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
                        void handleSaveConfig({
                          override_volume_percent: Number((e.target as HTMLInputElement).value),
                        });
                      }
                    }}
                    className="w-full accent-indigo-500 disabled:cursor-not-allowed"
                    aria-label="Override system volume percent"
                  />
                </label>
              </div>
            </section>
          )}

          {tab === "service" && (
            <section className="max-w-2xl space-y-4">
              <h2 className="text-xl font-semibold">Background Service</h2>
              <p className="text-sm text-slate-400">
                Autostart installs automatically when you turn protection on. Use these controls to repair or remove it.
                Uninstalling the app also removes autostart for .deb and Windows NSIS; for AppImage/macOS use Remove here.
              </p>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm">
                <p className="font-medium text-slate-200">
                  Status: {autostart?.installed ? "Installed" : "Not installed"}
                </p>
                <p className="mt-1 text-slate-400">{autostart?.detail ?? "Checking…"}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    setIsServiceBusy(true);
                    setError(null);
                    try {
                      const output = await getLidAlarmApi().installService();
                      setMessage(output || "Service installed");
                      await refresh();
                    } catch (err) {
                      setError(getErrorMessage(err, "Install failed"));
                    } finally {
                      setIsServiceBusy(false);
                    }
                  }}
                  disabled={isServiceBusy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Install background service"
                >
                  Install Autostart
                </button>
                <button
                  onClick={async () => {
                    setIsServiceBusy(true);
                    setError(null);
                    try {
                      const output = await getLidAlarmApi().uninstallService();
                      setMessage(output || "Service removed");
                      await refresh();
                    } catch (err) {
                      setError(getErrorMessage(err, "Uninstall failed"));
                    } finally {
                      setIsServiceBusy(false);
                    }
                  }}
                  disabled={isServiceBusy || !autostart?.installed}
                  className="rounded-lg bg-slate-700 px-4 py-2 hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-60"
                  aria-label="Remove background service"
                >
                  Remove Autostart
                </button>
                <button
                  onClick={() => getLidAlarmApi().openConfigDir()}
                  className="rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                  aria-label="Open config directory"
                >
                  Open Config Folder
                </button>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
