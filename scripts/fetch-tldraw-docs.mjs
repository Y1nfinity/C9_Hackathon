// Downloads tldraw's LLM-ready docs into docs/vendor/ (git-ignored) so agents
// write current tldraw code. Re-run after upgrading the tldraw package.
import { mkdirSync, writeFileSync } from "node:fs";

const FILES = ["llms-docs.txt", "llms-examples.txt"];
mkdirSync("docs/vendor", { recursive: true });

for (const name of FILES) {
  const url = `https://tldraw.dev/${name}`;
  const res = await fetch(url);
  if (!res.ok) {
    console.error(`fetch-docs: ${url} returned ${res.status}`);
    process.exitCode = 1;
    continue;
  }
  const text = await res.text();
  writeFileSync(`docs/vendor/tldraw-${name}`, text);
  console.log(`fetch-docs: saved docs/vendor/tldraw-${name} (${Math.round(text.length / 1024)} KB)`);
}
