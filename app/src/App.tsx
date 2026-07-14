import { useCallback, useEffect, useState } from "react";
import { ProtectionHero } from "./components/ProtectionHero";
import { getLidAlarmApi, isElectronApp } from "./lib/lidAlarm";
import type { DaemonStatus, PublicConfig } from "./types";

type Tab = "dashboard" | "security" | "behavior" | "service";

function isArmedState(state: DaemonStatus["state"] | undefined): boolean {
  return state === "armed" || state === "cooldown" || state === "alarming";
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

  const [electronReady, setElectronReady] = useState(isElectronApp());

  const isArmed = isArmedState(status?.state);

  const refresh = useCallback(async () => {
    if (!isElectronApp()) {
      setElectronReady(false);
      setError("Run this app with Electron: npm run electron:dev");
      return;
    }

    setElectronReady(true);
    const api = getLidAlarmApi();

    try {
      const nextStatus = await api.getStatus();
      setStatus(nextStatus);

      const nextConfig = await api.getConfig();
      setConfig(nextConfig);
      setError(null);
    } catch (err) {
      setStatus(null);
      setError(err instanceof Error ? err.message : "Failed to connect to daemon");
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
        await api.disarm();
        await api.updateConfig({ enabled: false });
        setMessage("Protection turned off");
      } else {
        await api.startDaemon();
        await api.arm();
        await api.updateConfig({ enabled: true, volume: 1 });
        setMessage("Protection turned on");
      }

      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update protection");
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
            <p className="text-sm text-slate-400">Trigger alarm when your laptop lid closes</p>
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
            </section>
          )}

          {tab === "service" && (
            <section className="max-w-2xl space-y-4">
              <h2 className="text-xl font-semibold">Background Service</h2>
              <p className="text-sm text-slate-400">
                Install the daemon to start automatically at login using systemd (Linux), launchd (macOS), or Task Scheduler (Windows).
              </p>
              <button
                onClick={async () => {
                  try {
                    const output = await getLidAlarmApi().installService();
                    setMessage(output || "Service installed");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Install failed");
                  }
                }}
                className="rounded-lg bg-indigo-600 px-4 py-2 hover:bg-indigo-500"
                aria-label="Install background service"
              >
                Install Autostart Service
              </button>
              <button onClick={() => getLidAlarmApi().openConfigDir()} className="ml-3 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700" aria-label="Open config directory">
                Open Config Folder
              </button>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
