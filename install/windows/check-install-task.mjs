import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "install-task.ps1");
const source = fs.readFileSync(scriptPath, "utf8");

const checks = [
  {
    name: "does not assign to read-only $PID",
    pass: !/\$pid\s*=/i.test(source),
  },
  {
    name: "uses a non-reserved daemon pid variable",
    pass: /\$daemonPid\s*=/.test(source),
  },
  {
    name: "binds AtLogOn trigger to current user",
    pass: /New-ScheduledTaskTrigger\s+-AtLogOn\s+-User\s+\$currentUser/.test(source),
  },
  {
    name: "registers task with current-user principal",
    pass:
      /New-ScheduledTaskPrincipal\s+-UserId\s+\$currentUser/.test(source) &&
      /Register-ScheduledTask[\s\S]*-Principal\s+\$principal/.test(source),
  },
];

const failed = checks.filter((check) => !check.pass);
if (failed.length > 0) {
  console.error(`install-task.ps1 checks failed (${failed.length}):`);
  for (const check of failed) console.error(`- ${check.name}`);
  process.exit(1);
}

console.log(`install-task.ps1 checks passed (${checks.length})`);
