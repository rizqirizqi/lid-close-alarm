import fs from "node:fs";
import path from "node:path";

export interface UiState {
  onboardingCompleted: boolean;
}

const DEFAULT_UI_STATE: UiState = {
  onboardingCompleted: false,
};

export function uiStatePath(userDataDir: string): string {
  return path.join(userDataDir, "ui-state.json");
}

export function readUiState(userDataDir: string): UiState {
  try {
    const raw = fs.readFileSync(uiStatePath(userDataDir), "utf8");
    const parsed = JSON.parse(raw) as Partial<UiState>;
    return {
      onboardingCompleted: Boolean(parsed.onboardingCompleted),
    };
  } catch {
    return { ...DEFAULT_UI_STATE };
  }
}

export function writeUiState(userDataDir: string, partial: Partial<UiState>): UiState {
  const next: UiState = {
    ...readUiState(userDataDir),
    ...partial,
  };
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.writeFileSync(uiStatePath(userDataDir), `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}
