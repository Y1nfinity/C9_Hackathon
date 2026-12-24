import { continuations, EMPTY_TAG_EDITS, type LabData, readContainer } from "@c9/engine";
import type { Container, Line, Token } from "@c9/model";
import { bench, describe } from "vitest";
import { KIT } from "../data/tags";
import { championFacts } from "./readings";

// How long the Lab takes to read every container after an edit. Run with `pnpm --filter web bench`.
// Dec 24, mean per read: typical 0.17 -> 0.11 ms, big 3.1 -> 0.74 ms, heavy 40 -> 2.3 ms, after indexing tokens by
// container and caching each champion's tags.

function lab(nContainers: number, perContainer: number, depth: number): LabData {
  const names = Object.keys(KIT.champions);
  const containers: Record<string, Container> = {};
  const tokens: Record<string, Token> = {};
  const lines: Record<string, Line> = {};
  for (let c = 0; c < nContainers; c += 1) {
    const id = `c${c}`;
    containers[id] = { id, name: id, enabled: true, ourDrafter: "first", lockedOut: { us: [], them: [] } };
    if (c % depth !== 0) lines[`l${c}`] = { id: `l${c}`, fromId: `c${c - 1}`, toId: id, trigger: { kind: "always" } };
    for (let t = 0; t < perContainer; t += 1) {
      const tid = `${id}-t${t}`;
      const as = t % 3 === 0 ? "ban" : t % 3 === 1 ? "pick" : "maybe";
      tokens[tid] = { id: tid, champion: names[(c * 7 + t * 13) % names.length] ?? "Azir", containerId: id, by: t % 2 ? "us" : "them", as, step: 1 + ((c + t) % 20) };
    }
  }
  return { tokens, containers, lines };
}

function readEverything(data: LabData) {
  const facts = championFacts(EMPTY_TAG_EDITS, null);
  const links = continuations(data);
  for (const id of Object.keys(data.containers)) readContainer(data, id, facts, links);
}

describe("read every container", () => {
  const typical = lab(6, 10, 3);
  const big = lab(30, 12, 5);
  const heavy = lab(80, 15, 6);
  bench("typical: 6 containers x 10 icons", () => readEverything(typical));
  bench("big: 30 containers x 12 icons, arrows 5 deep", () => readEverything(big));
  bench("heavy: 80 containers x 15 icons, arrows 6 deep", () => readEverything(heavy));
});
