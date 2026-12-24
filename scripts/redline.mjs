// Runs redline (https://github.com/Kevin-Liu-01/redline) over every source file we wrote:
// TypeScript, Python, SQL and scripts. Vendored skills in .agents/ and .claude/ are left out.
// Install it once with: pip install "git+https://github.com/Kevin-Liu-01/redline"
// Usage: pnpm review            (prints every finding)
//        pnpm review --fail-on high   (what CI runs)
import { execFileSync, spawnSync } from "node:child_process";

const files = execFileSync("git", ["ls-files", "*.ts", "*.tsx", "*.py", "*.sql", "*.mjs"], { encoding: "utf8" })
  .split(/\r?\n/)
  .filter((f) => f && !f.startsWith(".agents/") && !f.startsWith(".claude/"));

const failOn = process.argv.includes("--fail-on") ? process.argv[process.argv.indexOf("--fail-on") + 1] : "never";
const run = spawnSync("redline", ["check", "--fail-on", failOn, ...files], { stdio: "inherit", shell: process.platform === "win32" });
if (run.error) {
  console.error('review: redline isn\'t installed. Run: pip install "git+https://github.com/Kevin-Liu-01/redline"');
  process.exit(1);
}
process.exit(run.status ?? 1);
