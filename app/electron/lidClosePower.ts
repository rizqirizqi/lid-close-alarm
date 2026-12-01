import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const WINDOWS_SUB_BUTTONS_GUID = "4f971e89-eebd-4455-a8de-9e59040e7347";
const WINDOWS_LIDACTION_GUID = "5ca83367-6e45-459f-a27b-476b1d01c936";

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
  platform: NodeJS.Platform;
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

const LINUX_POWER_SCHEMAS = [
  "org.cinnamon.settings-daemon.plugins.power",
  "org.gnome.settings-daemon.plugins.power",
  "com.canonical.unity.settings-daemon.plugins.power",
] as const;

const SAFE_KINDS = new Set<LidCloseActionKind>(["do_nothing", "blank", "lock"]);

function classifyAction(raw: string): LidCloseActionKind {
  const value = raw.trim().toLowerCase().replace(/^['"]|['"]$/g, "");

  if (
    value === "0" ||
    value === "0x00000000" ||
    value === "nothing" ||
    value === "do nothing" ||
    value === "ignore" ||
    value === "donothing"
  ) {
    return "do_nothing";
  }

  if (value === "blank") {
    return "blank";
  }

  if (value === "lock") {
    return "lock";
  }

  if (
    value === "1" ||
    value === "0x00000001" ||
    value === "sleep" ||
    value === "suspend" ||
    value === "hybrid-sleep" ||
    value === "suspend-then-hibernate"
  ) {
    return "sleep";
  }

  if (value === "2" || value === "0x00000002" || value === "hibernate") {
    return "hibernate";
  }

  if (
    value === "3" ||
    value === "0x00000003" ||
    value === "shutdown" ||
    value === "poweroff" ||
    value === "shut down"
  ) {
    return "shutdown";
  }

  if (value === "logout") {
    return "logout";
  }

  return "unknown";
}

function kindLabel(kind: LidCloseActionKind): string {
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

function isSleepLike(kind: LidCloseActionKind): boolean {
  return kind === "sleep" || kind === "hibernate" || kind === "shutdown" || kind === "logout";
}

function makeSource(
  source: LidClosePowerSourceStatus["source"],
  label: string,
  raw: string,
): LidClosePowerSourceStatus {
  const kind = classifyAction(raw);
  return {
    source,
    label,
    raw: raw.trim().replace(/^['"]|['"]$/g, ""),
    kind,
    isSleepLike: isSleepLike(kind),
  };
}

function desktopEnvironment(): string | null {
  const value =
    process.env.XDG_CURRENT_DESKTOP ||
    process.env.DESKTOP_SESSION ||
    process.env.XDG_SESSION_DESKTOP ||
    "";
  return value.trim() || null;
}

async function runCommand(command: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync(command, args, {
    timeout: 8_000,
    windowsHide: true,
    maxBuffer: 1024 * 1024,
  });
  return String(stdout).trim();
}

function decodeWindowsConsoleOutput(buffer: Buffer): string {
  const nullCount = buffer.reduce((count, byte) => count + (byte === 0 ? 1 : 0), 0);
  const text =
    nullCount > buffer.length / 4
      ? buffer.toString("utf16le")
      : buffer.toString("utf8");
  return text.replace(/^\uFEFF/, "").replace(/\0/g, "").trim();
}

function windowsPowerCfgPath(): string {
  return path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "powercfg.exe");
}

async function runWindowsPowerCfg(args: string[]): Promise<string> {
  const candidates = [windowsPowerCfgPath(), "powercfg.exe", "powercfg"];
  let lastError: unknown;

  for (const command of candidates) {
    try {
      const { stdout } = await execFileAsync(command, args, {
        timeout: 8_000,
        windowsHide: true,
        encoding: "buffer",
        maxBuffer: 1024 * 1024,
      });
      return decodeWindowsConsoleOutput(stdout);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error("powercfg failed");
}

function parseWindowsPowercfgIndexes(output: string): { ac?: string; dc?: string } {
  const normalized = output.replace(/\r\n/g, "\n");
  const acMatch =
    normalized.match(/AC Power Setting Index:\s*(0x[0-9a-fA-F]+|\d+)/i) ??
    normalized.match(/ACSettingIndex\s*[:=]\s*(0x[0-9a-fA-F]+|\d+)/i);
  const dcMatch =
    normalized.match(/DC Power Setting Index:\s*(0x[0-9a-fA-F]+|\d+)/i) ??
    normalized.match(/DCSettingIndex\s*[:=]\s*(0x[0-9a-fA-F]+|\d+)/i);
  return {
    ac: acMatch?.[1],
    dc: dcMatch?.[1],
  };
}

async function readWindowsLidIndexesViaPowerCfg(): Promise<{ ac?: string; dc?: string }> {
  const queryArgsList = [
    ["/QH", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION"],
    ["/QH", "SCHEME_CURRENT", WINDOWS_SUB_BUTTONS_GUID, WINDOWS_LIDACTION_GUID],
    ["/QUERY", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION"],
    ["/QUERY", "SCHEME_CURRENT", WINDOWS_SUB_BUTTONS_GUID, WINDOWS_LIDACTION_GUID],
  ];

  for (const args of queryArgsList) {
    try {
      const output = await runWindowsPowerCfg(args);
      const indexes = parseWindowsPowercfgIndexes(output);
      if (indexes.ac || indexes.dc) {
        return indexes;
      }
    } catch {
      // try next query form
    }
  }

  return {};
}

async function readWindowsLidIndexesViaPowerShell(): Promise<{ ac?: string; dc?: string }> {
  const script = `
$ErrorActionPreference = 'Stop'
$active = & powercfg.exe /getactivescheme
if ($active -notmatch '([0-9a-fA-F-]{36})') { throw 'Could not resolve active power scheme' }
$scheme = $Matches[1]
$path = "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\User\\PowerSchemes\\$scheme\\${WINDOWS_SUB_BUTTONS_GUID}\\${WINDOWS_LIDACTION_GUID}"
$props = Get-ItemProperty -LiteralPath $path -ErrorAction SilentlyContinue
if (-not $props) {
  # Fall back to powercfg hidden query and emit machine-readable indexes.
  $out = & powercfg.exe /QH $scheme ${WINDOWS_SUB_BUTTONS_GUID} ${WINDOWS_LIDACTION_GUID} 2>&1 | Out-String
  $ac = [regex]::Match($out, 'AC Power Setting Index:\\s*(0x[0-9a-fA-F]+|\\d+)', 'IgnoreCase').Groups[1].Value
  $dc = [regex]::Match($out, 'DC Power Setting Index:\\s*(0x[0-9a-fA-F]+|\\d+)', 'IgnoreCase').Groups[1].Value
  Write-Output "AC=$ac"
  Write-Output "DC=$dc"
  exit 0
}
Write-Output ("AC=0x{0:X8}" -f [int]$props.ACSettingIndex)
Write-Output ("DC=0x{0:X8}" -f [int]$props.DCSettingIndex)
`;

  const output = await runCommand("powershell.exe", [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    script,
  ]);

  const ac = output.match(/^AC=(.+)$/m)?.[1]?.trim();
  const dc = output.match(/^DC=(.+)$/m)?.[1]?.trim();
  return {
    ac: ac && ac !== "" ? ac : undefined,
    dc: dc && dc !== "" ? dc : undefined,
  };
}

async function readWindowsLidIndexes(): Promise<{ ac?: string; dc?: string }> {
  const fromPowerCfg = await readWindowsLidIndexesViaPowerCfg();
  if (fromPowerCfg.ac || fromPowerCfg.dc) {
    return fromPowerCfg;
  }

  try {
    return await readWindowsLidIndexesViaPowerShell();
  } catch {
    return {};
  }
}

async function getWindowsStatus(): Promise<LidClosePowerStatus> {
  const guideSteps = [
    "Open Control Panel → Hardware and Sound → Power Options → Choose what closing the lid does.",
    "Set On battery and Plugged in to Do nothing.",
    "Click Save changes, then return here and refresh.",
  ];

  try {
    const indexes = await readWindowsLidIndexes();
    const sources: LidClosePowerSourceStatus[] = [];

    if (indexes.ac !== undefined) {
      sources.push(makeSource("ac", "Plugged in", indexes.ac));
    }
    if (indexes.dc !== undefined) {
      sources.push(makeSource("battery", "On battery", indexes.dc));
    }

    if (sources.length === 0) {
      return {
        platform: "win32",
        supported: true,
        checked: false,
        needsAttention: true,
        canFix: true,
        summary:
          "Could not read the Windows lid-close power setting. You can still set it to Do nothing from here, or open Power Settings.",
        sources: [],
        guideSteps,
        settingsCommandAvailable: true,
        desktopEnvironment: null,
      };
    }

    const needsAttention = sources.some((item) => item.isSleepLike || !SAFE_KINDS.has(item.kind));
    const summary = needsAttention
      ? "Windows still puts this laptop to sleep (or powers it off) when the lid closes. Change both lid-close actions to Do nothing so the alarm can keep sounding."
      : "Windows lid-close is set to Do nothing. Good for alarm reliability.";

    return {
      platform: "win32",
      supported: true,
      checked: true,
      needsAttention,
      canFix: needsAttention,
      summary,
      sources,
      guideSteps,
      settingsCommandAvailable: true,
      desktopEnvironment: null,
    };
  } catch (error) {
    return {
      platform: "win32",
      supported: true,
      checked: false,
      needsAttention: true,
      canFix: true,
      summary: error instanceof Error ? error.message : "Failed to query Windows lid-close settings",
      sources: [],
      guideSteps,
      settingsCommandAvailable: true,
      desktopEnvironment: null,
    };
  }
}

async function readGsettingsAction(schema: string, key: string): Promise<string | null> {
  try {
    return await runCommand("gsettings", ["get", schema, key]);
  } catch {
    return null;
  }
}

function readLogindLidAction(): string | null {
  try {
    const content = fs.readFileSync("/etc/systemd/logind.conf", "utf8");
    const match = content.match(/^\s*HandleLidSwitch\s*=\s*(\S+)/m);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

async function getLinuxStatus(): Promise<LidClosePowerStatus> {
  const de = desktopEnvironment();
  const deLower = (de ?? "").toLowerCase();
  const isCinnamon = deLower.includes("cinnamon");
  const isGnome =
    deLower.includes("gnome") ||
    deLower.includes("unity") ||
    deLower.includes("ubuntu") ||
    deLower.includes("pop");

  const guideSteps = isCinnamon
    ? [
        "Open System Settings → Power Management.",
        "Set When lid is closed (on battery and when plugged in) to Do nothing / Blank screen — not Suspend.",
        "Return here and refresh to confirm.",
      ]
    : isGnome
      ? [
          "Open Settings → Power.",
          "Set Power Button Behavior / Automatic Suspend so lid close does not suspend immediately.",
          "Or run: gsettings set org.gnome.settings-daemon.plugins.power lid-close-ac-action 'nothing' (and the battery key).",
          "Return here and refresh to confirm.",
        ]
      : [
          "Open your desktop’s Power / Energy settings.",
          "Set lid-close action to Do nothing (or Ignore) for battery and AC.",
          "If needed, set HandleLidSwitch=ignore in /etc/systemd/logind.conf and reboot.",
          "Return here and refresh to confirm.",
        ];

  let sources: LidClosePowerSourceStatus[] = [];
  let usedSchema: string | null = null;

  for (const schema of LINUX_POWER_SCHEMAS) {
    const ac = await readGsettingsAction(schema, "lid-close-ac-action");
    const battery = await readGsettingsAction(schema, "lid-close-battery-action");
    if (!ac && !battery) {
      continue;
    }

    usedSchema = schema;
    if (ac) sources.push(makeSource("ac", "Plugged in", ac));
    if (battery) sources.push(makeSource("battery", "On battery", battery));
    break;
  }

  if (sources.length === 0) {
    const logind = readLogindLidAction();
    if (logind) {
      sources = [makeSource("general", "systemd-logind HandleLidSwitch", logind)];
    }
  }

  if (sources.length === 0) {
    return {
      platform: "linux",
      supported: true,
      checked: false,
      needsAttention: true,
      canFix: false,
      summary:
        "Could not detect lid-close power settings for this desktop. Check Power settings and set lid-close to Do nothing.",
      sources: [],
      guideSteps,
      settingsCommandAvailable: true,
      desktopEnvironment: de,
    };
  }

  // Prefer DE gsettings over a conflicting logind Ignore when both exist.
  const needsAttention = sources.some((item) => item.isSleepLike);
  const canFix = Boolean(usedSchema) && needsAttention;
  const summary = needsAttention
    ? `Lid close is still set to ${sources
        .filter((item) => item.isSleepLike)
        .map((item) => kindLabel(item.kind))
        .join(" / ")}. Change it to Do nothing so sleep does not cut the alarm short.`
    : usedSchema
      ? "Lid-close action looks safe (Do nothing / blank / lock). Good for alarm reliability."
      : "systemd-logind lid handling looks safe. Good for alarm reliability.";

  return {
    platform: "linux",
    supported: true,
    checked: true,
    needsAttention,
    canFix,
    summary,
    sources,
    guideSteps,
    settingsCommandAvailable: true,
    desktopEnvironment: de,
  };
}

async function getMacStatus(): Promise<LidClosePowerStatus> {
  return {
    platform: "darwin",
    supported: false,
    checked: false,
    needsAttention: false,
    canFix: false,
    summary: "Automatic lid-close power checks are not available on macOS yet.",
    sources: [],
    guideSteps: [
      "Keep the Mac awake while testing the alarm (for example with caffeinate or Energy Saver settings).",
      "Full lid-close power guidance for macOS is coming soon.",
    ],
    settingsCommandAvailable: false,
    desktopEnvironment: null,
  };
}

export async function getLidClosePowerStatus(): Promise<LidClosePowerStatus> {
  if (process.platform === "win32") {
    return getWindowsStatus();
  }
  if (process.platform === "linux") {
    return getLinuxStatus();
  }
  if (process.platform === "darwin") {
    return getMacStatus();
  }

  return {
    platform: process.platform,
    supported: false,
    checked: false,
    needsAttention: false,
    canFix: false,
    summary: "Lid-close power checks are not supported on this platform.",
    sources: [],
    guideSteps: [],
    settingsCommandAvailable: false,
    desktopEnvironment: null,
  };
}

async function findLinuxWritableSchema(): Promise<string | null> {
  for (const schema of LINUX_POWER_SCHEMAS) {
    const ac = await readGsettingsAction(schema, "lid-close-ac-action");
    const battery = await readGsettingsAction(schema, "lid-close-battery-action");
    if (ac || battery) {
      return schema;
    }
  }
  return null;
}

async function fixWindowsLidClose(): Promise<void> {
  const attempts: string[][] = [
    ["/setacvalueindex", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION", "0"],
    ["/setdcvalueindex", "SCHEME_CURRENT", "SUB_BUTTONS", "LIDACTION", "0"],
    ["/setacvalueindex", "SCHEME_CURRENT", WINDOWS_SUB_BUTTONS_GUID, WINDOWS_LIDACTION_GUID, "0"],
    ["/setdcvalueindex", "SCHEME_CURRENT", WINDOWS_SUB_BUTTONS_GUID, WINDOWS_LIDACTION_GUID, "0"],
  ];

  // Prefer alias form; if either fails, retry with explicit GUIDs.
  try {
    await runWindowsPowerCfg(attempts[0]);
    await runWindowsPowerCfg(attempts[1]);
  } catch {
    await runWindowsPowerCfg(attempts[2]);
    await runWindowsPowerCfg(attempts[3]);
  }

  await runWindowsPowerCfg(["/setactive", "SCHEME_CURRENT"]);
}

async function fixLinuxLidClose(): Promise<void> {
  const schema = await findLinuxWritableSchema();
  if (!schema) {
    throw new Error("No writable desktop power schema found for lid-close");
  }

  await runCommand("gsettings", ["set", schema, "lid-close-ac-action", "nothing"]);
  await runCommand("gsettings", ["set", schema, "lid-close-battery-action", "nothing"]);
}

export async function fixLidCloseToDoNothing(): Promise<LidClosePowerFixResult> {
  try {
    if (process.platform === "win32") {
      await fixWindowsLidClose();
    } else if (process.platform === "linux") {
      await fixLinuxLidClose();
    } else {
      const status = await getLidClosePowerStatus();
      return {
        ok: false,
        message: "Automatic lid-close fix is not supported on this platform yet.",
        status,
      };
    }

    const status = await getLidClosePowerStatus();
    if (status.checked && status.needsAttention) {
      return {
        ok: false,
        message:
          "Tried to set lid-close to Do nothing, but the OS still reports a sleep-like action. Open Power Settings and change it manually.",
        status,
      };
    }

    return {
      ok: true,
      message: "Lid-close is now set to Do nothing for battery and plugged in.",
      status: status.checked
        ? status
        : {
            ...status,
            checked: true,
            needsAttention: false,
            canFix: false,
            summary: "Lid-close was set to Do nothing. Recheck if you want to confirm the OS value.",
          },
    };
  } catch (error) {
    const status = await getLidClosePowerStatus();
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Failed to update lid-close power setting",
      status,
    };
  }
}

function spawnDetached(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
    });
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
    child.once("error", reject);
  });
}

export async function openLidClosePowerSettings(): Promise<{ ok: boolean; message: string }> {
  if (process.platform === "win32") {
    try {
      await spawnDetached("control.exe", [
        "/name",
        "Microsoft.PowerOptions",
        "/page",
        "pageGlobalSettings",
      ]);
      return { ok: true, message: "Opened Windows lid-close power settings" };
    } catch {
      try {
        await spawnDetached("control.exe", ["powercfg.cpl"]);
        return { ok: true, message: "Opened Windows Power Options" };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : "Failed to open Power Options",
        };
      }
    }
  }

  if (process.platform === "linux") {
    const de = (desktopEnvironment() ?? "").toLowerCase();
    const candidates: Array<[string, string[]]> = [];

    if (de.includes("cinnamon")) {
      candidates.push(["cinnamon-settings", ["power"]]);
    }
    if (de.includes("gnome") || de.includes("ubuntu") || de.includes("pop") || de.includes("unity")) {
      candidates.push(["gnome-control-center", ["power"]]);
    }
    if (de.includes("kde") || de.includes("plasma")) {
      candidates.push(["systemsettings", ["kcm_powerdevilprofilesconfig"]]);
      candidates.push(["systemsettings5", ["kcm_powerdevilprofilesconfig"]]);
    }

    candidates.push(
      ["cinnamon-settings", ["power"]],
      ["gnome-control-center", ["power"]],
      ["systemsettings", ["kcm_powerdevilprofilesconfig"]],
      ["xfce4-power-manager-settings", []],
    );

    for (const [command, args] of candidates) {
      try {
        await spawnDetached(command, args);
        return { ok: true, message: `Opened ${command}` };
      } catch {
        // try next
      }
    }

    return {
      ok: false,
      message: "Could not open a Power settings app. Use the steps below instead.",
    };
  }

  return { ok: false, message: "Opening power settings is not supported on this platform yet." };
}
