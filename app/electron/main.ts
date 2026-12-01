import { app, BrowserWindow, dialog, ipcMain, Menu, Tray, nativeImage, screen, shell } from "electron";
import { spawn, execFile, ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  fixLidCloseToDoNothing,
  getLidClosePowerStatus,
  openLidClosePowerSettings,
} from "./lidClosePower.js";
import { readUiState, writeUiState } from "./uiState.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_PORT = 45123;
const DAEMON_READY_TIMEOUT_MS = 15_000;
const GITHUB_ISSUES_URL = "https://github.com/rizqirizqi/lid-close-alarm/issues";

function daemonConfigDir(): string {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? "", "lid-close-alarm");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "lid-close-alarm");
  }
  return path.join(os.homedir(), ".config", "lid-close-alarm");
}

function electronUserDataDir(): string {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? "", "lid-close-alarm-electron");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "lid-close-alarm-electron");
  }
  return path.join(os.homedir(), ".config", "lid-close-alarm-electron");
}

app.setPath("userData", electronUserDataDir());

let mainWindow: BrowserWindow | null = null;
let unlockWindow: BrowserWindow | null = null;
let suppressUnlockOverlay = false;
let unlockOverlayShown = false;
let lastAlarmingState: boolean | null = null;
let unlockSyncInFlight = false;
let tray: Tray | null = null;
let daemonProcess: ChildProcess | null = null;
let alarmPollTimer: ReturnType<typeof setInterval> | null = null;

interface AppConfigFile {
  ipc_token?: string;
  ipc_port?: number;
}

interface PublicConfig {
  enabled: boolean;
  volume: number;
  sound_path: string | null;
  skip_when_docked: boolean;
  override_system_volume: boolean;
  override_volume_percent: number;
  password_is_set: boolean;
}

const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  enabled: true,
  volume: 1,
  sound_path: null,
  skip_when_docked: true,
  override_system_volume: true,
  override_volume_percent: 100,
  password_is_set: false,
};

function configDir(): string {
  return daemonConfigDir();
}

function configPath(): string {
  return path.join(configDir(), "config.toml");
}

function portFilePath(): string {
  return path.join(configDir(), "daemon.port");
}

function pidFilePath(): string {
  return path.join(configDir(), "daemon.pid");
}

function readConfigFile(): AppConfigFile {
  try {
    const raw = fs.readFileSync(configPath(), "utf8");
    const result: AppConfigFile = {};
    const tokenMatch = raw.match(/^ipc_token\s*=\s*"([^"]+)"/m);
    const portMatch = raw.match(/^ipc_port\s*=\s*(\d+)/m);
    if (tokenMatch) result.ipc_token = tokenMatch[1];
    if (portMatch) result.ipc_port = Number(portMatch[1]);
    return result;
  } catch {
    return {};
  }
}

function readDaemonPort(): number {
  try {
    const fromFile = Number.parseInt(fs.readFileSync(portFilePath(), "utf8").trim(), 10);
    if (!Number.isNaN(fromFile) && fromFile > 0) {
      return fromFile;
    }
  } catch {
    // fall through
  }

  return readConfigFile().ipc_port ?? DEFAULT_PORT;
}

function daemonBinaryPath(): string {
  if (app.isPackaged) {
    return path.join(
      process.resourcesPath,
      "daemon",
      process.platform === "win32" ? "lid-close-alarm-daemon.exe" : "lid-close-alarm-daemon",
    );
  }

  const candidates = [
    path.resolve(__dirname, "../resources/daemon/lid-close-alarm-daemon"),
    path.resolve(__dirname, "../../daemon/target/release/lid-close-alarm-daemon"),
    path.resolve(__dirname, "../../daemon/target/debug/lid-close-alarm-daemon"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

function installResourcePath(...segments: string[]): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "install", ...segments);
  }
  return path.resolve(__dirname, "../../install", ...segments);
}

function linuxResetScriptPath(): string {
  return installResourcePath("linux", "reset-security.sh");
}

function macosResetScriptPath(): string {
  return installResourcePath("macos", "reset-security.sh");
}

function windowsResetScriptPath(): string {
  return installResourcePath("windows", "reset-security.ps1");
}

interface AutostartStatus {
  installed: boolean;
  enabled: boolean;
  active: boolean;
  detail: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeForAppleScript(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function escapeForPowerShellSingleQuote(value: string): string {
  return value.replace(/'/g, "''");
}

function connectionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  const cause = String((error as Error & { cause?: unknown }).cause ?? "").toLowerCase();

  return (
    message.includes("fetch failed") ||
    message.includes("econnrefused") ||
    message.includes("enotfound") ||
    message.includes("socket") ||
    cause.includes("econnrefused") ||
    cause.includes("connect")
  );
}

async function daemonFetch<T>(
  endpoint: string,
  options: RequestInit & { requireAuth?: boolean } = {},
): Promise<T> {
  const { requireAuth = true, ...fetchOptions } = options;
  const cfg = readConfigFile();
  const port = readDaemonPort();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(fetchOptions.headers as Record<string, string>),
  };

  if (requireAuth && cfg.ipc_token) {
    headers.Authorization = `Bearer ${cfg.ipc_token}`;
  }

  let response: Response;
  try {
    response = await fetch(`http://127.0.0.1:${port}${endpoint}`, {
      ...fetchOptions,
      headers,
    });
  } catch (error) {
    if (connectionError(error)) {
      throw new Error("Daemon is not running. Click Start Daemon or run: lid-close-alarm-daemon --foreground");
    }
    throw error;
  }

  if (!response.ok) {
    const text = await response.text();
    const message = text || `Request failed: ${response.status}`;
    const error = new Error(message) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  const text = await response.text();
  if (!text.trim()) {
    return undefined as T;
  }

  return JSON.parse(text) as T;
}

async function isDaemonReachable(): Promise<boolean> {
  try {
    await daemonFetch("/status", { requireAuth: false });
    return true;
  } catch {
    return false;
  }
}

async function waitForDaemonReady(): Promise<void> {
  const deadline = Date.now() + DAEMON_READY_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (await isDaemonReachable()) {
      return;
    }
    await sleep(250);
  }

  throw new Error("Daemon failed to start. Check daemon.log in the config folder.");
}

async function waitForDaemonStopped(timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (!(await isDaemonReachable())) {
      return;
    }
    await sleep(200);
  }
}

function spawnDaemonProcess(): void {
  const binary = daemonBinaryPath();
  if (!fs.existsSync(binary)) {
    throw new Error(`Daemon binary not found at ${binary}. Build it with: cd daemon && cargo build --release`);
  }

  daemonProcess = spawn(binary, ["--foreground"], {
    detached: false,
    stdio: "ignore",
    windowsHide: true,
    env: {
      ...process.env,
      LID_CLOSE_ALARM_EXTERNAL_UNLOCK: "1",
      DISPLAY: process.env.DISPLAY ?? ":0",
      WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY ?? "",
    },
  });

  daemonProcess.on("exit", () => {
    daemonProcess = null;
  });

  daemonProcess.on("error", (error) => {
    daemonProcess = null;
    console.error("Daemon process error:", error);
  });
}

async function startDaemon(): Promise<void> {
  if (await isDaemonReachable()) {
    return;
  }

  if (!daemonProcess) {
    spawnDaemonProcess();
  }

  await waitForDaemonReady();
}

async function refreshInstalledDaemonBinary(): Promise<void> {
  if (process.platform !== "linux") {
    return;
  }

  const source = daemonBinaryPath();
  const destination = path.join(os.homedir(), ".local", "bin", "lid-close-alarm-daemon");
  if (!fs.existsSync(source)) {
    return;
  }

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
  fs.chmodSync(destination, 0o755);

  try {
    await runCommand("systemctl", ["--user", "restart", "lid-close-alarm.service"]);
    await waitForDaemonReady();
  } catch (error) {
    console.error("Failed to restart user daemon service after binary refresh:", error);
  }
}

async function claimExternalUnlock(): Promise<void> {
  try {
    await daemonFetch("/external-unlock/claim", { method: "POST", requireAuth: false });
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 404) {
      console.warn("Daemon missing external unlock API; refreshing installed daemon binary");
      try {
        await refreshInstalledDaemonBinary();
        await daemonFetch("/external-unlock/claim", { method: "POST", requireAuth: false });
        return;
      } catch (retryError) {
        console.error("Failed to claim external unlock UI after daemon refresh:", retryError);
        return;
      }
    }
    console.error("Failed to claim external unlock UI:", error);
  }
}

async function releaseExternalUnlock(): Promise<void> {
  try {
    if (!(await isDaemonReachable())) {
      return;
    }
    await daemonFetch("/external-unlock/release", { method: "POST", requireAuth: false });
  } catch (error) {
    console.error("Failed to release external unlock UI:", error);
  }
}

async function ensureDaemonRunning(): Promise<boolean> {
  try {
    if (await isDaemonReachable()) {
      await claimExternalUnlock();
      return true;
    }

    await startDaemon();
    await claimExternalUnlock();
    return true;
  } catch (error) {
    console.error("Failed to ensure daemon is running:", error);
    return false;
  }
}

function readDaemonPid(): number | null {
  try {
    const value = fs.readFileSync(pidFilePath(), "utf8").trim();
    const pid = Number.parseInt(value, 10);
    return Number.isNaN(pid) || pid <= 0 ? null : pid;
  } catch {
    return null;
  }
}

function readAppMetadata(): { version: string; description: string } {
  try {
    const pkgPath = path.join(__dirname, "../package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { version?: string; description?: string };
    return {
      version: pkg.version ?? "0.0.0",
      description: pkg.description ?? "Trigger alarm when your laptop lid closes",
    };
  } catch {
    return { version: "0.0.0", description: "Trigger alarm when your laptop lid closes" };
  }
}

function showAboutDialog(): void {
  const { version, description } = readAppMetadata();

  void dialog.showMessageBox({
    type: "info",
    title: "About Lid Close Alarm",
    message: "Lid Close Alarm",
    detail: `${description}\n\nVersion ${version}`,
    buttons: ["OK"],
    noLink: true,
  });
}

function createApplicationMenu(): void {
  const isMac = process.platform === "darwin";
  const { version } = readAppMetadata();

  if (isMac) {
    app.setAboutPanelOptions({
      applicationName: "Lid Close Alarm",
      applicationVersion: version,
      version,
      copyright: "MIT License",
    });
  }

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" as const },
              { type: "separator" as const },
              { role: "services" as const },
              { type: "separator" as const },
              { role: "hide" as const },
              { role: "hideOthers" as const },
              { role: "unhide" as const },
              { type: "separator" as const },
              { role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: "Help",
      submenu: [
        {
          label: "Report a Bug",
          click: () => {
            void shell.openExternal(GITHUB_ISSUES_URL);
          },
        },
        {
          label: "About Lid Close Alarm",
          click: () => showAboutDialog(),
        },
      ],
    },
  ];

  if (!isMac) {
    template.unshift({
      label: "File",
      submenu: [{ role: "quit" as const }],
    });
  }

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 920,
    height: 700,
    minWidth: 760,
    minHeight: 600,
    title: "Lid Close Alarm",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.on("close", (event) => {
    if (tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
}

function createTray() {
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip("Lid Close Alarm");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open Settings", click: () => mainWindow?.show() },
      { type: "separator" },
      { label: "Quit", click: () => { tray?.destroy(); tray = null; app.quit(); } },
    ]),
  );
  tray.on("click", () => mainWindow?.show());
}

function unlockTargetBounds(win?: BrowserWindow | null) {
  const display = win && !win.isDestroyed()
    ? screen.getDisplayMatching(win.getBounds())
    : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return display.bounds;
}

function boundsMatch(
  left: { x: number; y: number; width: number; height: number },
  right: { x: number; y: number; width: number; height: number },
) {
  return left.x === right.x
    && left.y === right.y
    && left.width === right.width
    && left.height === right.height;
}

function applyUnlockFullscreen(win: BrowserWindow) {
  const bounds = unlockTargetBounds(win);

  win.setMenuBarVisibility(false);
  win.setAlwaysOnTop(true, "screen-saver", 1);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  if (process.platform === "linux") {
    if (!boundsMatch(win.getBounds(), bounds)) {
      win.setBounds(bounds);
    }
    win.setKiosk(true);
    return;
  }

  // Windows: avoid OS fullscreen. Native fullscreen + default thickFrame causes
  // DWM/taskbar flicker and focus fights that make the password field hard to use.
  // Cover the monitor with a borderless always-on-top window instead.
  if (process.platform === "win32") {
    if (win.isFullScreen()) {
      win.setFullScreen(false);
    }
    if (!boundsMatch(win.getBounds(), bounds)) {
      win.setBounds(bounds);
    }
    return;
  }

  if (!boundsMatch(win.getBounds(), bounds)) {
    win.setBounds(bounds);
  }
  if (!win.isFullScreen()) {
    win.setFullScreen(true);
  }
}

function ensureUnlockWindowCoverage() {
  if (!unlockOverlayShown || !unlockWindow || unlockWindow.isDestroyed()) {
    return;
  }

  const win = unlockWindow;
  const bounds = unlockTargetBounds(win);
  // Only move if needed — avoid setAlwaysOnTop/focus churn that blurs the password field.
  if (!boundsMatch(win.getBounds(), bounds)) {
    win.setBounds(bounds);
  }
}

function showUnlockWindow() {
  if (unlockOverlayShown && unlockWindow && !unlockWindow.isDestroyed()) {
    return;
  }

  if (unlockWindow && !unlockWindow.isDestroyed()) {
    unlockOverlayShown = true;
    applyUnlockFullscreen(unlockWindow);
    if (!unlockWindow.isVisible()) {
      unlockWindow.show();
    }
    unlockWindow.focus();
    return;
  }

  unlockOverlayShown = true;
  const initialBounds = unlockTargetBounds(null);
  unlockWindow = new BrowserWindow({
    show: false,
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    frame: false,
    // Removes Windows DWM resize/fullscreen animations that flash the overlay.
    thickFrame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    closable: false,
    // Windows uses fake fullscreen via bounds; keep OS fullscreen elsewhere.
    fullscreenable: process.platform !== "win32",
    backgroundColor: "#0c0c12",
    webPreferences: {
      preload: path.join(__dirname, "unlock-preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  unlockWindow.setMenu(null);
  unlockWindow.loadFile(path.join(__dirname, "unlock.html"));
  unlockWindow.once("ready-to-show", () => {
    if (!unlockWindow || unlockWindow.isDestroyed()) {
      return;
    }
    applyUnlockFullscreen(unlockWindow);
    unlockWindow.show();
    unlockWindow.focus();
  });
  unlockWindow.on("closed", () => {
    unlockWindow = null;
    unlockOverlayShown = false;
  });
}

function hideUnlockWindow() {
  if (!unlockOverlayShown && !unlockWindow) {
    return;
  }

  unlockOverlayShown = false;
  const win = unlockWindow;
  unlockWindow = null;

  if (!win || win.isDestroyed()) {
    return;
  }

  try {
    if (process.platform === "linux") {
      win.setKiosk(false);
    }
    if (process.platform !== "win32" && win.isFullScreen()) {
      win.setFullScreen(false);
    }
    win.setAlwaysOnTop(false);
    win.setClosable(true);
    win.hide();
    win.destroy();
  } catch (error) {
    console.error("Failed to hide unlock window:", error);
  }
}

async function syncUnlockWindowWithDaemon() {
  if (unlockSyncInFlight) {
    return;
  }

  unlockSyncInFlight = true;
  try {
    // Claim before status so the daemon never opens its own password dialog
    // while Electron is about to show the unlock overlay.
    await claimExternalUnlock();
    const status = await daemonFetch<{ alarming: boolean }>("/status", { requireAuth: false });
    const alarming = Boolean(status?.alarming);

    if (alarming === lastAlarmingState) {
      return;
    }

    lastAlarmingState = alarming;

    if (alarming) {
      if (!suppressUnlockOverlay) {
        showUnlockWindow();
      }
      return;
    }

    suppressUnlockOverlay = false;
    hideUnlockWindow();
  } catch {
    // Keep a visible unlock overlay up across transient daemon blips so typing
    // is not interrupted by hide/show flicker.
    if (unlockOverlayShown && unlockWindow && !unlockWindow.isDestroyed()) {
      return;
    }
    lastAlarmingState = null;
    hideUnlockWindow();
  } finally {
    unlockSyncInFlight = false;
  }
}

function startAlarmPolling() {
  if (alarmPollTimer) {
    return;
  }

  void syncUnlockWindowWithDaemon();
  alarmPollTimer = setInterval(() => {
    void syncUnlockWindowWithDaemon();
  }, 500);
}

function stopAlarmPolling() {
  if (alarmPollTimer) {
    clearInterval(alarmPollTimer);
    alarmPollTimer = null;
  }
  lastAlarmingState = null;
  hideUnlockWindow();
}

function stopDaemon(): Promise<void> {
  return new Promise((resolve) => {
    if (!daemonProcess) {
      resolve();
      return;
    }

    daemonProcess.once("exit", () => {
      daemonProcess = null;
      resolve();
    });
    daemonProcess.kill();
  });
}

async function stopKnownDaemonProcesses(): Promise<void> {
  await stopDaemon();

  const pid = readDaemonPid();
  if (!pid) {
    await waitForDaemonStopped();
    return;
  }

  try {
    process.kill(pid);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("ESRCH")) {
      throw error;
    }
  }

  await waitForDaemonStopped();
}

function runCommand(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
        return;
      }

      resolve(stdout.trim());
    });
  });
}

async function runAdminReset(): Promise<string> {
  const targetConfigPath = configPath();

  if (process.platform === "linux") {
    const scriptPath = linuxResetScriptPath();
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Reset script not found at ${scriptPath}`);
    }

    return runCommand("pkexec", [scriptPath, targetConfigPath]);
  }

  if (process.platform === "darwin") {
    const scriptPath = macosResetScriptPath();
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Reset script not found at ${scriptPath}`);
    }

    const shellCommand = `"${escapeForAppleScript(scriptPath)}" "${escapeForAppleScript(targetConfigPath)}"`;
    const appleScript = `do shell script "${shellCommand}" with administrator privileges`;
    return runCommand("osascript", ["-e", appleScript]);
  }

  if (process.platform === "win32") {
    const scriptPath = windowsResetScriptPath();
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Reset script not found at ${scriptPath}`);
    }

    const escapedScriptPath = escapeForPowerShellSingleQuote(scriptPath);
    const escapedConfigPath = escapeForPowerShellSingleQuote(targetConfigPath);
    const command = [
      "$process = Start-Process powershell",
      "-Verb RunAs",
      "-PassThru",
      "-Wait",
      `-ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','${escapedScriptPath}','${escapedConfigPath}')`,
      ";",
      "if ($process.ExitCode -ne 0) { exit $process.ExitCode }",
      ";",
      "Write-Output 'Password reset complete. Protection has been turned off.'",
    ].join(" ");

    return runCommand("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command]);
  }

  throw new Error("Unsupported platform");
}

function runPlatformScript(scriptPath: string, extraArgs: string[] = []): Promise<string> {
  if (!fs.existsSync(scriptPath)) {
    return Promise.reject(new Error(`Script not found at ${scriptPath}`));
  }

  return new Promise((resolve, reject) => {
    if (process.platform === "win32") {
      execFile(
        "powershell",
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, ...extraArgs],
        (error, stdout, stderr) => {
          if (error) reject(new Error(stderr || error.message));
          else resolve(stdout.trim());
        },
      );
      return;
    }

    execFile("bash", [scriptPath, ...extraArgs], (error, stdout, stderr) => {
      if (error) reject(new Error(stderr || error.message));
      else resolve(stdout.trim());
    });
  });
}

function runInstallScript(): Promise<string> {
  if (process.platform === "linux") {
    return runPlatformScript(installResourcePath("linux", "install.sh"), [daemonBinaryPath()]);
  }
  if (process.platform === "darwin") {
    return runPlatformScript(installResourcePath("macos", "install.sh"), [daemonBinaryPath()]);
  }
  if (process.platform === "win32") {
    return runPlatformScript(installResourcePath("windows", "install-task.ps1"), [daemonBinaryPath()]);
  }
  return Promise.reject(new Error("Unsupported platform"));
}

function runUninstallScript(): Promise<string> {
  if (process.platform === "linux") {
    return runPlatformScript(installResourcePath("linux", "uninstall.sh"));
  }
  if (process.platform === "darwin") {
    return runPlatformScript(installResourcePath("macos", "uninstall.sh"));
  }
  if (process.platform === "win32") {
    return runPlatformScript(installResourcePath("windows", "uninstall-task.ps1"));
  }
  return Promise.reject(new Error("Unsupported platform"));
}

async function getAutostartStatus(): Promise<AutostartStatus> {
  const reachable = await isDaemonReachable();

  if (process.platform === "linux") {
    const servicePath = path.join(os.homedir(), ".config", "systemd", "user", "lid-close-alarm.service");
    const binaryPath = path.join(os.homedir(), ".local", "bin", "lid-close-alarm-daemon");
    const unitExists = fs.existsSync(servicePath);
    const binaryExists = fs.existsSync(binaryPath);
    let enabled = false;
    let active = false;

    try {
      enabled = (await runCommand("systemctl", ["--user", "is-enabled", "lid-close-alarm.service"])) === "enabled";
    } catch {
      enabled = false;
    }

    try {
      active = (await runCommand("systemctl", ["--user", "is-active", "lid-close-alarm.service"])) === "active";
    } catch {
      active = false;
    }

    const installed = unitExists && binaryExists;
    const runningLabel = active
      ? "running"
      : reachable
        ? "daemon running outside systemd"
        : "not running";
    return {
      installed,
      enabled,
      active,
      detail: installed
        ? `systemd ${enabled ? "enabled" : "installed"}; ${runningLabel}`
        : "Autostart not installed",
    };
  }

  if (process.platform === "darwin") {
    const plistPath = path.join(os.homedir(), "Library", "LaunchAgents", "com.lidclosealarm.daemon.plist");
    const binaryPath = path.join(os.homedir(), ".local", "bin", "lid-close-alarm-daemon");
    const installed = fs.existsSync(plistPath) && fs.existsSync(binaryPath);
    let active = false;

    try {
      const list = await runCommand("launchctl", ["list"]);
      active = list.includes("com.lidclosealarm.daemon");
    } catch {
      active = false;
    }

    const runningLabel = active ? "loaded" : reachable ? "daemon running outside launchd" : "not loaded";
    return {
      installed,
      enabled: installed,
      active,
      detail: installed
        ? `launchd agent installed; ${runningLabel}`
        : "Autostart not installed",
    };
  }

  if (process.platform === "win32") {
    const installDir = path.join(process.env.LOCALAPPDATA ?? "", "LidCloseAlarm");
    const binaryPath = path.join(installDir, "lid-close-alarm-daemon.exe");
    let taskExists = false;
    let active = false;

    try {
      const output = await runCommand("powershell", [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        "$t = Get-ScheduledTask -TaskName 'LidCloseAlarmDaemon' -ErrorAction SilentlyContinue; if (-not $t) { exit 1 }; Write-Output $t.State",
      ]);
      taskExists = true;
      active = output.trim().toLowerCase() === "running";
    } catch {
      taskExists = false;
    }

    const installed = taskExists && fs.existsSync(binaryPath);
    const runningLabel = active
      ? "running"
      : reachable
        ? "daemon running outside Task Scheduler"
        : "not running";
    return {
      installed,
      enabled: taskExists,
      active,
      detail: installed
        ? `Task Scheduler registered; ${runningLabel}`
        : "Autostart not installed",
    };
  }

  return {
    installed: false,
    enabled: false,
    active: false,
    detail: "Unsupported platform",
  };
}

async function startInstalledAutostart(): Promise<void> {
  if (process.platform === "linux") {
    await runCommand("systemctl", ["--user", "start", "lid-close-alarm.service"]);
    return;
  }

  if (process.platform === "darwin") {
    const plistPath = path.join(os.homedir(), "Library", "LaunchAgents", "com.lidclosealarm.daemon.plist");
    try {
      await runCommand("launchctl", ["bootstrap", `gui/${process.getuid?.() ?? 501}`, plistPath]);
    } catch {
      await runCommand("launchctl", ["load", plistPath]);
    }
    return;
  }

  if (process.platform === "win32") {
    await runCommand("powershell", [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      "Start-ScheduledTask -TaskName 'LidCloseAlarmDaemon'",
    ]);
  }
}

async function installAutostartService(): Promise<string> {
  await stopKnownDaemonProcesses();
  const output = await runInstallScript();
  await waitForDaemonReady();
  return output;
}

async function ensureAutostartInstalled(): Promise<{ ok: boolean; message: string }> {
  try {
    const status = await getAutostartStatus();
    if (status.installed && status.enabled) {
      if (!status.active) {
        await stopKnownDaemonProcesses();
        await startInstalledAutostart();
        await waitForDaemonReady();
        const next = await getAutostartStatus();
        return { ok: true, message: next.detail };
      }
      return { ok: true, message: status.detail };
    }
    const output = await installAutostartService();
    return { ok: true, message: output || "Autostart installed" };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

app.whenReady().then(async () => {
  createApplicationMenu();
  createWindow();
  createTray();

  screen.on("display-metrics-changed", ensureUnlockWindowCoverage);
  screen.on("display-added", ensureUnlockWindowCoverage);
  screen.on("display-removed", ensureUnlockWindowCoverage);

  ipcMain.handle("daemon:start", async () => {
    await startDaemon();
    return daemonFetch("/status", { requireAuth: false });
  });

  ipcMain.handle("daemon:stop", async () => {
    await stopDaemon();
    return { ok: true };
  });

  ipcMain.handle("daemon:status", async () => {
    try {
      return await daemonFetch("/status", { requireAuth: false });
    } catch {
      return null;
    }
  });

  ipcMain.handle("daemon:config:get", async () => {
    try {
      if (!(await isDaemonReachable())) {
        return DEFAULT_PUBLIC_CONFIG;
      }
      const config = await daemonFetch<Partial<PublicConfig>>("/config");
      return { ...DEFAULT_PUBLIC_CONFIG, ...config };
    } catch {
      return DEFAULT_PUBLIC_CONFIG;
    }
  });

  ipcMain.handle("daemon:config:put", async (_e, body: unknown) => {
    await ensureDaemonRunning();
    return daemonFetch("/config", { method: "PUT", body: JSON.stringify(body) });
  });

  ipcMain.handle("daemon:password", async (_e, body: unknown) => {
    await ensureDaemonRunning();
    return daemonFetch("/password", { method: "POST", body: JSON.stringify(body) });
  });

  ipcMain.handle("daemon:arm", async () => {
    await ensureDaemonRunning();
    return daemonFetch("/arm", { method: "POST" });
  });

  ipcMain.handle("daemon:disarm", async () => {
    await ensureDaemonRunning();
    return daemonFetch("/disarm", { method: "POST" });
  });

  ipcMain.handle("daemon:disarm-password", async (_e, body: { password: string }) => {
    await ensureDaemonRunning();
    try {
      await daemonFetch("/disarm-password", { method: "POST", body: JSON.stringify(body) });
      suppressUnlockOverlay = true;
      lastAlarmingState = null;
      hideUnlockWindow();
      void syncUnlockWindowWithDaemon();
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && (error as Error & { status?: number }).status === 401) {
        throw new Error("Incorrect password");
      }
      throw error;
    }
  });

  ipcMain.handle("daemon:disable-protection", async (_e, body: { password: string }) => {
    await ensureDaemonRunning();
    try {
      await daemonFetch("/disable-protection", { method: "POST", body: JSON.stringify(body) });
      suppressUnlockOverlay = true;
      lastAlarmingState = null;
      hideUnlockWindow();
      void syncUnlockWindowWithDaemon();
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && (error as Error & { status?: number }).status === 401) {
        throw new Error("Incorrect password");
      }
      throw error;
    }
  });

  ipcMain.handle("daemon:test-alarm", async () => {
    await ensureDaemonRunning();
    return daemonFetch("/test-alarm", { method: "POST" });
  });

  ipcMain.handle("daemon:simulate-lid-close", async () => {
    await ensureDaemonRunning();
    return daemonFetch("/simulate-lid-close", { method: "POST" });
  });

  ipcMain.handle("daemon:reset-password-admin", async () => {
    try {
      await stopKnownDaemonProcesses();
      const message = await runAdminReset();
      await startDaemon();
      return message || "Password reset complete. Protection has been turned off.";
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.toLowerCase().includes("user canceled")) {
        throw new Error("Admin reset was canceled");
      }
      if (message.toLowerCase().includes("the operation was canceled")) {
        throw new Error("Admin reset was canceled");
      }
      throw error;
    }
  });

  ipcMain.handle("daemon:install", async () => installAutostartService());
  ipcMain.handle("daemon:uninstall", async () => runUninstallScript());
  ipcMain.handle("daemon:autostart-status", async () => getAutostartStatus());
  ipcMain.handle("daemon:ensure-autostart", async () => ensureAutostartInstalled());
  ipcMain.handle("app:paths", () => ({ configDir: configDir(), configPath: configPath(), daemonBinary: daemonBinaryPath() }));
  ipcMain.handle("app:open-config-dir", () => shell.openPath(configDir()));
  ipcMain.handle("app:open-external", async (_event, url: unknown) => {
    if (url !== GITHUB_ISSUES_URL) {
      throw new Error("URL is not allowed");
    }
    await shell.openExternal(GITHUB_ISSUES_URL);
    return { ok: true };
  });
  ipcMain.handle("app:lid-close-power", async () => getLidClosePowerStatus());
  ipcMain.handle("app:open-lid-close-power-settings", async () => openLidClosePowerSettings());
  ipcMain.handle("app:fix-lid-close-power", async () => fixLidCloseToDoNothing());
  ipcMain.handle("app:onboarding-status", async () => {
    const ui = readUiState(electronUserDataDir());
    if (ui.onboardingCompleted) {
      return { completed: true, passwordIsSet: true, protectionEnabled: true };
    }

    let passwordIsSet = false;
    let protectionEnabled = false;

    try {
      if (await isDaemonReachable()) {
        const config = await daemonFetch<Partial<PublicConfig>>("/config");
        passwordIsSet = Boolean(config.password_is_set);
        protectionEnabled = Boolean(config.enabled);
      }
    } catch {
      // Fresh installs without a reachable daemon still show onboarding.
    }

    // Existing installs that already completed setup manually should not be forced through it.
    if (passwordIsSet && protectionEnabled) {
      writeUiState(electronUserDataDir(), { onboardingCompleted: true });
      return { completed: true, passwordIsSet, protectionEnabled };
    }

    return { completed: false, passwordIsSet, protectionEnabled };
  });
  ipcMain.handle("app:onboarding-complete", async () => {
    writeUiState(electronUserDataDir(), { onboardingCompleted: true });
    return { completed: true };
  });

  void ensureDaemonRunning().then((running) => {
    if (running) {
      void claimExternalUnlock();
    }
  });
  startAlarmPolling();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  stopAlarmPolling();
  void releaseExternalUnlock();
  void stopDaemon();
});
