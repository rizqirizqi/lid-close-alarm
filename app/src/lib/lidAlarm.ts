import type { LidAlarmApi } from "../types";

export function getLidAlarmApi(): LidAlarmApi {
  if (typeof window === "undefined" || !window.lidAlarm) {
    throw new Error(
      "Electron bridge unavailable. Start the settings app with: npm run electron:dev",
    );
  }
  return window.lidAlarm;
}

export function isElectronApp(): boolean {
  return typeof window !== "undefined" && Boolean(window.lidAlarm);
}
