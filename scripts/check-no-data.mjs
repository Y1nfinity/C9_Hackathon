// Fails if any licensed GRID data (or a file derived from it) is tracked or staged.
// Runs as a pre-commit hook and via `pnpm check-data`.
import { execSync } from "node:child_process";

const DATA_PATTERN =
  /\.(zst|jsonl|parquet|sqlite|duckdb)$|stl-hackathon-2026-grid-starter|^data\/(raw|derived)\//i;

// If git can't list the files, fail: a check that can't look must not report "no data found".
function list(cmd) {
  try {
    return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).split(/\r?\n/).filter(Boolean);
  } catch (err) {
    console.error(`check-data: couldn't run "${cmd}", so nothing was checked.`);
    console.error(String(err.stderr || err.message).trim());
    process.exit(1);
  }
}

const files = new Set([
  ...list("git ls-files"),
  ...list("git diff --cached --name-only --diff-filter=ACMR"),
]);
const bad = [...files].filter((f) => DATA_PATTERN.test(f));

if (bad.length > 0) {
  console.error("Licensed hackathon data must never be committed. Found:");
  for (const f of bad) console.error(`  ${f}`);
  console.error("Unstage these files (git restore --staged <file>) and keep them outside the repo.");
  process.exit(1);
}
console.log("check-data: no licensed data files tracked or staged.");
