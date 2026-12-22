// Fails if two files in one folder have names that differ only by letter case (Budget.tsx and
// budget.ts). Windows and macOS ignore case, so `import "./Budget"` opens budget.ts there while
// Linux and CI open Budget.tsx: the app goes blank on one machine and works on another.
// Runs first in `pnpm test`.
import { readdirSync } from "node:fs";
import { join, parse } from "node:path";

const ROOTS = ["apps/web/src", "packages"];
const SKIP = new Set(["node_modules", "dist", ".vite"]);

function clashes(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const out = entries.filter((e) => e.isDirectory() && !SKIP.has(e.name)).flatMap((e) => clashes(join(dir, e.name)));
  const byName = new Map();
  for (const e of entries.filter((x) => x.isFile())) {
    const name = parse(e.name).name; // "Budget" from Budget.tsx; "budget.test" from budget.test.ts
    const key = name.toLowerCase();
    byName.set(key, (byName.get(key) ?? new Set()).add(name));
  }
  for (const names of byName.values()) if (names.size > 1) out.push(`${dir}: ${[...names].join(", ")}`);
  return out;
}

const found = ROOTS.flatMap((root) => clashes(root));
if (found.length > 0) {
  console.error("check-file-names: these names differ only by letter case, which breaks imports on Windows and macOS:");
  for (const f of found) console.error(`  ${f}`);
  process.exit(1);
}
console.log("check-file-names: no names that differ only by case.");
