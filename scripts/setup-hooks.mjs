// Points git at the repo's .githooks folder so the data check runs before every commit.
import { execSync } from "node:child_process";

try {
  execSync("git rev-parse --is-inside-work-tree", { stdio: "ignore" });
  execSync("git config core.hooksPath .githooks", { stdio: "ignore" });
  console.log("setup-hooks: git hooks enabled (.githooks)");
} catch {
  console.log("setup-hooks: not a git repo yet, skipped");
}
