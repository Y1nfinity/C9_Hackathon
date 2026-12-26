import { branchesOf } from "@c9/engine";
import type { Container, Line, LiveCopy, Playbook, SeriesGamePlan, SeriesPlan, Token } from "@c9/model";

// Sharing a series without a server: the series, its playbooks and the Lab containers they read,
// packed into a file or squeezed into a link's #fragment (which browsers never send anywhere).
// Opening one is read-only; copying it in gives every record a fresh id, so it can't overwrite
// anything the viewer already has, even when they open their own share.

export const SHARE_APP = "draftgraph-share";
export const SHARE_VERSION = 1;
/** Longer links break in some chat apps and email clients; past this, share the file. */
export const MAX_LINK_CHARS = 12_000;
const HASH = "#share=";

export interface SharePack {
  app: typeof SHARE_APP;
  version: number;
  sharedAt: string;
  series: SeriesPlan;
  playbooks: Playbook[];
  containers: Container[];
  tokens: Token[];
  lines: Line[];
  /** The sharer's scouting note on the opponent. */
  scoutNote?: string;
}

export interface ShareSource {
  seriesPlans: Record<string, SeriesPlan>;
  playbooks: Record<string, Playbook>;
  containers: Record<string, Container>;
  tokens: Record<string, Token>;
  lines: Record<string, Line>;
  scoutNotes: Record<string, string>;
}

export function packSeries(src: ShareSource, seriesId: string, now = new Date()): SharePack | undefined {
  const series = src.seriesPlans[seriesId];
  if (!series) return undefined;
  const playbooks = Object.values(src.playbooks).filter((p) => p.seriesId === seriesId);
  const lab = { tokens: src.tokens, containers: src.containers, lines: src.lines };
  const ids = new Set<string>();
  for (const p of playbooks) for (const b of branchesOf(lab, p)) ids.add(b.id);
  // A container reads what it continues from, so bring the chain above each root too.
  for (const line of Object.values(src.lines)) if (!line.removed && ids.has(line.toId) && src.containers[line.fromId]) ids.add(line.fromId);

  const containers = [...ids].flatMap((id) => {
    const c = src.containers[id];
    return c && !c.removed ? [c] : [];
  });
  const kept = new Set(containers.map((c) => c.id));
  const note = series.opponentTeamId ? src.scoutNotes[series.opponentTeamId] : undefined;
  return {
    app: SHARE_APP,
    version: SHARE_VERSION,
    sharedAt: now.toISOString(),
    // An unfinished live copy belongs to the sharer's draft in progress; a finished one stays for the review.
    series: { ...series, games: series.games.map(({ live: _live, ...g }) => g) },
    playbooks,
    containers,
    tokens: Object.values(src.tokens).filter((t) => !t.removed && t.containerId !== null && kept.has(t.containerId)),
    lines: Object.values(src.lines).filter((l) => !l.removed && kept.has(l.fromId) && kept.has(l.toId)),
    ...(note ? { scoutNote: note } : {}),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether a parsed file is a share (as opposed to a full backup). */
export const isShare = (value: unknown): boolean => isObject(value) && value.app === SHARE_APP;

/** Throws with a readable message when it isn't a share. */
export function readPack(value: unknown): SharePack {
  if (!isObject(value) || value.app !== SHARE_APP) throw new Error("That isn't a DraftGraph share.");
  if (typeof value.version !== "number" || value.version > SHARE_VERSION) throw new Error("That share comes from a newer version of DraftGraph.");
  const s = value.series;
  if (!isObject(s) || typeof s.id !== "string" || !Array.isArray(s.games)) throw new Error("That share has no series in it.");
  if (!hasPackShape(value)) throw new Error("That share is incomplete.");
  return value;
}

function hasPackShape(value: Record<string, unknown>): value is Record<string, unknown> & SharePack {
  return typeof value.sharedAt === "string" && isObject(value.series) && (["playbooks", "containers", "tokens", "lines"] as const).every((key) => Array.isArray(value[key]));
}

// ---- the link -------------------------------------------------------------------------------

const toBase64Url = (bytes: Uint8Array) => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (text: string) => {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** "#share=..." for this pack, compressed. */
export async function shareFragment(pack: SharePack): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(pack));
  return HASH + toBase64Url(await pipe(bytes, new CompressionStream("deflate-raw")));
}

/** The pack in a "#share=..." fragment, or undefined when the fragment isn't a share. Throws if it's damaged. */
export async function packFromFragment(hash: string): Promise<SharePack | undefined> {
  if (!hash.startsWith(HASH)) return undefined;
  let text: string;
  try {
    text = new TextDecoder().decode(await pipe(fromBase64Url(hash.slice(HASH.length)), new DecompressionStream("deflate-raw")));
  } catch {
    throw new Error("That share link is damaged or cut short. Ask for the file instead.");
  }
  return readPack(JSON.parse(text));
}

// ---- copying in -----------------------------------------------------------------------------

/**
 * The series and playbooks to save once the containers exist in the viewer's Lab under new ids.
 * `containerIds` maps each shared container id to its new one; `newId` makes the rest.
 */
export function remapSeries(pack: SharePack, containerIds: ReadonlyMap<string, string>, newId: () => string): { series: SeriesPlan; playbooks: Playbook[] } {
  const seriesId = newId();
  const playbookIds = new Map(pack.playbooks.map((p) => [p.id, newId()]));
  const c = (id: string) => containerIds.get(id) ?? id;
  const copy = (lc: LiveCopy): LiveCopy => ({
    ...lc,
    playbookId: playbookIds.get(lc.playbookId) ?? lc.playbookId,
    branches: lc.branches.map((b) => ({ ...b, id: c(b.id), parentId: b.parentId === null ? null : c(b.parentId) })),
    names: Object.fromEntries(Object.entries(lc.names).map(([id, name]) => [c(id), name])),
  });
  const games = pack.series.games.map((g): SeriesGamePlan => {
    const { live: _live, played, playbookId, ...rest } = g;
    const mapped = playbookId ? playbookIds.get(playbookId) : undefined;
    return { ...rest, ...(mapped ? { playbookId: mapped } : {}), ...(played ? { played: copy(played) } : {}) };
  });
  return {
    series: { ...pack.series, id: seriesId, games },
    playbooks: pack.playbooks.map((p) => ({
      ...p,
      id: playbookIds.get(p.id) ?? newId(),
      seriesId,
      rootContainerId: c(p.rootContainerId),
      mainLine: p.mainLine.map(c),
    })),
  };
}

/** Containers in tree order (parents before children), with their depth, for laying them out. */
export function layoutOrder(pack: Pick<SharePack, "containers" | "lines">): { container: Container; depth: number; row: number }[] {
  const children = new Map<string, string[]>();
  const hasParent = new Set<string>();
  for (const l of pack.lines) {
    children.set(l.fromId, [...(children.get(l.fromId) ?? []), l.toId]);
    hasParent.add(l.toId);
  }
  const byId = new Map(pack.containers.map((c) => [c.id, c]));
  const out: { container: Container; depth: number; row: number }[] = [];
  const seen = new Set<string>();
  const rows = new Map<number, number>();
  const visit = (id: string, depth: number) => {
    const container = byId.get(id);
    if (!container || seen.has(id)) return;
    seen.add(id);
    const row = rows.get(depth) ?? 0;
    rows.set(depth, row + 1);
    out.push({ container, depth, row });
    for (const child of children.get(id) ?? []) visit(child, depth + 1);
  };
  for (const c of pack.containers) if (!hasParent.has(c.id)) visit(c.id, 0);
  for (const c of pack.containers) visit(c.id, 0); // anything left in a cycle
  return out;
}
