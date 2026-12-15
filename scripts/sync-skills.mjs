// .agents/skills is the single source of truth for agent skills.
// Air and Junie read it directly; Claude Code reads .claude/skills, so we copy there.
// (A copy, not a symlink, because symlinks are unreliable in git on Windows.)
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";

const SRC = ".agents/skills";
const TARGETS = [".claude/skills"];

if (!existsSync(SRC)) {
  console.log("sync-skills: no .agents/skills folder, skipped");
  process.exit(0);
}
for (const target of TARGETS) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(SRC, target, { recursive: true });
  console.log(`sync-skills: copied ${SRC} -> ${target}`);
}
