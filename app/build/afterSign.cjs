"use strict";

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

/**
 * Fail the macOS package step if the .app seal is invalid.
 * Unsigned Apple Silicon Electron bundles keep a stale linker signature and
 * Gatekeeper reports them as "damaged" with no Open Anyway path.
 */
exports.default = async function afterSign(context) {
  if (context.electronPlatformName !== "darwin") return;

  const appName = context.packager.appInfo.productFilename;
  const appPath = path.join(context.appOutDir, `${appName}.app`);
  if (!fs.existsSync(appPath)) {
    throw new Error(`Expected app bundle at ${appPath}`);
  }

  execFileSync(
    "codesign",
    ["--verify", "--deep", "--strict", "--verbose=2", appPath],
    { stdio: "inherit" },
  );
};
