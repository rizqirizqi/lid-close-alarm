export interface DaemonStatus {
  version: string;
  state: "disarmed" | "armed" | "alarming" | "cooldown";
  lid_closed: boolean;
  is_docked: boolean;
  alarming: boolean;
  password_is_set: boolean;
  enabled: boolean;
}

export interface PublicConfig {
  enabled: boolean;
  volume: number;
  sound_path: string | null;
  skip_when_docked: boolean;
  override_system_volume: boolean;
  override_volume_percent: number;
  password_is_set: boolean;
}

export interface AutostartStatus {
  installed: boolean;
  enabled: boolean;
  active: boolean;
  detail: string;
}

export type LidCloseActionKind =
  | "do_nothing"
  | "blank"
  | "lock"
  | "sleep"
  | "hibernate"
  | "shutdown"
  | "logout"
  | "unknown";

export interface LidClosePowerSourceStatus {
  source: "ac" | "battery" | "general";
  label: string;
  raw: string;
  kind: LidCloseActionKind;
  isSleepLike: boolean;
}

export interface LidClosePowerStatus {
  platform: string;
  supported: boolean;
  checked: boolean;
  needsAttention: boolean;
  canFix: boolean;
  summary: string;
  sources: LidClosePowerSourceStatus[];
  guideSteps: string[];
  settingsCommandAvailable: boolean;
  desktopEnvironment: string | null;
}

export interface LidClosePowerFixResult {
  ok: boolean;
  message: string;
  status: LidClosePowerStatus;
}

export interface LidAlarmApi {
  startDaemon: () => Promise<DaemonStatus>;
  stopDaemon: () => Promise<{ ok: boolean }>;
  getStatus: () => Promise<DaemonStatus | null>;
  getConfig: () => Promise<PublicConfig>;
  updateConfig: (body: Partial<PublicConfig>) => Promise<void>;
  setPassword: (body: { current_password?: string; new_password: string }) => Promise<void>;
  arm: () => Promise<void>;
  disarm: () => Promise<void>;
  disarmWithPassword: (body: { password: string }) => Promise<{ ok: boolean }>;
  disableProtection: (body: { password: string }) => Promise<{ ok: boolean }>;
  testAlarm: () => Promise<void>;
  simulateLidClose: () => Promise<void>;
  resetPasswordWithAdmin: () => Promise<string>;
  installService: () => Promise<string>;
  uninstallService: () => Promise<string>;
  getAutostartStatus: () => Promise<AutostartStatus>;
  ensureAutostart: () => Promise<{ ok: boolean; message: string }>;
  getPaths: () => Promise<{ configDir: string; configPath: string; daemonBinary: string }>;
  openConfigDir: () => Promise<string>;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  getLidClosePowerStatus: () => Promise<LidClosePowerStatus>;
  openLidClosePowerSettings: () => Promise<{ ok: boolean; message: string }>;
  fixLidCloseToDoNothing: () => Promise<LidClosePowerFixResult>;
  getOnboardingStatus: () => Promise<{
    completed: boolean;
    passwordIsSet: boolean;
    protectionEnabled: boolean;
  }>;
  completeOnboarding: () => Promise<{ completed: boolean }>;
}

declare global {
  interface Window {
    lidAlarm: LidAlarmApi;
  }
}
