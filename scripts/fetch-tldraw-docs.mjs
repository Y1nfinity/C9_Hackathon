// Downloads tldraw's LLM-ready docs into docs/vendor/ (git-ignored) so agents
// write current tldraw code. Re-run after upgrading the tldraw package.
import { mkdirSync, writeFileSync } from "node:fs";

const FILES = ["llms-docs.txt", "llms-examples.txt"];
const TIMEOUT_MS = 60_000;
mkdirSync("docs/vendor", { recursive: true });

// Both files at once; each reports its own result.
await Promise.all(
  FILES.map(async (name) => {
    const url = `https://tldraw.dev/${name}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`returned ${res.status}`);
      const text = await res.text();
      writeFileSync(`docs/vendor/tldraw-${name}`, text);
      console.log(`fetch-docs: saved docs/vendor/tldraw-${name} (${Math.round(text.length / 1024)} KB)`);
    } catch (err) {
      console.error(`fetch-docs: ${url} failed: ${err.message}`);
      process.exitCode = 1;
    }
  }),
);
