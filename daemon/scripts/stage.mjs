import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const daemonDir = path.join(root, "daemon");
const outDir = path.join(root, "app/resources/daemon");
const assetsDir = path.join(root, "assets");

const binaryName = process.platform === "win32" ? "lid-close-alarm-daemon.exe" : "lid-close-alarm-daemon";
const builtBinary = path.join(daemonDir, "target/release", binaryName);
const destBinary = path.join(outDir, binaryName);
const alarmAsset = path.join(assetsDir, "default-alarm.wav");
const destAlarm = path.join(outDir, "default-alarm.wav");

if (!fs.existsSync(builtBinary)) {
  console.error(`Daemon binary not found: ${builtBinary}`);
  console.error("Run cargo build --release in daemon/ first.");
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
// Unlink first so staging still works when a previous daemon process still has the
// destination binary mapped (Linux ETXTBSY on overwrite).
try {
  fs.unlinkSync(destBinary);
} catch (error) {
  if (error && typeof error === "object" && "code" in error && error.code !== "ENOENT") {
    throw error;
  }
}
fs.copyFileSync(builtBinary, destBinary);
if (process.platform !== "win32") {
  fs.chmodSync(destBinary, 0o755);
}

if (fs.existsSync(alarmAsset)) {
  fs.copyFileSync(alarmAsset, destAlarm);
}

console.log(`Staged daemon to ${outDir}`);
