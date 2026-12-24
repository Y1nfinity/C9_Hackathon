import type {
  ChampionId,
  Container,
  Drafter,
  Line,
  Lockouts,
  Party,
  ResolvedTag,
  Role,
  Side,
  TagDef,
  Token,
} from "@c9/model";
import { DRAFT_ORDER } from "./draftOrder";
import { countTokens, inferOurDrafter, slotLabel, type TokenCounts } from "./experiment";

// What a Lab container says, read from the store alone. It describes problems and never blocks.
// The rules are in docs/tasks/T04-lab-cards.md, "Reading a container".

export interface LabData {
  tokens: Record<string, Token>;
  containers: Record<string, Container>;
  lines: Record<string, Line>;
}

/** Facts about champions, passed in so the engine holds no data. */
export interface ChampionFacts {
  /** Kit tags, core and minor. */
  tagsOf(champion: ChampionId): readonly ResolvedTag[];
  /** The role it's played in most, if known. */
  usualRole(champion: ChampionId): Role | undefined;
  /** Tags worth pointing out when no pick brings them. */
  wanted: readonly TagDef[];
}

// ---- which container continues from which ----------------------------------------------------

export interface IgnoredLine {
  lineId: string;
  reason: "second-parent" | "loop" | "not-container";
}

export interface Continuations {
  /** Child container id -> where it continues from. */
  parentOf: Map<string, { parentId: string; lineId: string }>;
  ignored: IgnoredLine[];
}

/** A container continues from at most one other: the first arrow drawn into it that isn't a loop. */
export function continuations({ containers, lines }: Pick<LabData, "containers" | "lines">): Continuations {
  const parentOf: Continuations["parentOf"] = new Map();
  const ignored: IgnoredLine[] = [];
  const isLive = (id: string) => containers[id] !== undefined && !containers[id].removed;
  const startsFrom = (id: string, ancestor: string) => {
    for (let at: string | undefined = id; at !== undefined; at = parentOf.get(at)?.parentId) if (at === ancestor) return true;
    return false;
  };

  for (const line of Object.values(lines)) {
    if (line.removed) continue;
    if (!isLive(line.fromId) || !isLive(line.toId)) ignored.push({ lineId: line.id, reason: "not-container" });
    else if (startsFrom(line.fromId, line.toId)) ignored.push({ lineId: line.id, reason: "loop" });
    else if (parentOf.has(line.toId)) ignored.push({ lineId: line.id, reason: "second-parent" });
    else parentOf.set(line.toId, { parentId: line.fromId, lineId: line.id });
  }
  return { parentOf, ignored };
}

// ---- resolving: the container plus everything it continues from ------------------------------

/**
 * Live tokens grouped by container, built once per token map. The store replaces the map on every
 * change and never edits it in place, so the map itself is the cache key.
 */
const byContainer = new WeakMap<LabData["tokens"], Map<string, Token[]>>();

function tokensIn(tokens: LabData["tokens"], containerId: string): Token[] {
  let index = byContainer.get(tokens);
  if (!index) {
    index = new Map();
    for (const t of Object.values(tokens)) {
      if (t.removed || t.containerId === null) continue;
      const list = index.get(t.containerId);
      if (list) list.push(t);
      else index.set(t.containerId, [t]);
    }
    byContainer.set(tokens, index);
  }
  return index.get(containerId) ?? [];
}

export interface Replaced {
  /** The inherited token that no longer counts. */
  old: Token;
  by: Token;
}

export interface Resolved {
  /** Container ids from the first in the chain down to this one. */
  path: string[];
  /** Every token that counts, inherited ones first. */
  tokens: Token[];
  inherited: Token[];
  own: Token[];
  replaced: Replaced[];
  lockedOut: Lockouts;
  ourSide?: Side;
  /** As set on the container or the nearest one above it. Not worked out from labels. */
  ourDrafter?: Drafter;
  teams: { us?: string; them?: string };
}

const isSettled = (t: Token) => t.as === "pick" || t.as === "ban";
const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/** Does a token in a continuation take the place of one it inherits? */
function replaces(own: Token, old: Token): boolean {
  if (own.champion === old.champion) return true;
  if (own.step !== undefined && own.step === old.step) return true;
  // Picking a mid settles "maybe one of these mids".
  return own.as === "pick" && old.as === "maybe" && old.step === undefined && own.by === old.by && own.role !== undefined && own.role === old.role;
}

export function resolveContainer(data: LabData, id: string, links: Continuations = continuations(data)): Resolved {
  const path: string[] = [];
  for (let at: string | undefined = id; at !== undefined; at = links.parentOf.get(at)?.parentId) path.unshift(at);

  let tokens: Token[] = [];
  let own: Token[] = [];
  const replaced: Replaced[] = [];
  let lockedOut: Lockouts = { us: [], them: [] };
  let ourSide: Side | undefined;
  let ourDrafter: Drafter | undefined;
  let teams: Resolved["teams"] = {};

  for (const containerId of path) {
    own = [...tokensIn(data.tokens, containerId)]; // a copy: the index is shared between reads
    const kept: Token[] = [];
    for (const old of tokens) {
      const by = own.find((t) => replaces(t, old));
      if (by) replaced.push({ old, by });
      else kept.push(old);
    }
    tokens = [...kept, ...own];

    const container = data.containers[containerId];
    if (!container) continue;
    lockedOut = { us: union(lockedOut.us, container.lockedOut.us), them: union(lockedOut.them, container.lockedOut.them) };
    ourSide = container.ourSide ?? ourSide;
    ourDrafter = container.ourDrafter ?? ourDrafter;
    teams = { us: container.teams?.us ?? teams.us, them: container.teams?.them ?? teams.them };
  }

  const mine = new Set(own);
  return { path, tokens, inherited: tokens.filter((t) => !mine.has(t)), own, replaced, lockedOut, ourSide, ourDrafter, teams };
}

// ---- problems --------------------------------------------------------------------------------

export type ProblemCode =
  | "champion-twice"
  | "step-twice"
  | "pick-order"
  | "wrong-team"
  | "wrong-type"
  | "fearless-pick"
  | "fearless-ban"
  | "too-many"
  | "same-role"
  | "second-parent"
  | "loop";

export interface Problem {
  code: ProblemCode;
  message: string;
  tokenIds: string[];
  lineId?: string;
}

const TEAM = { us: "We", them: "They" } as const;
const list = (names: readonly string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Whose token this is: its label, or the team its slot belongs to. */
export function partyOfToken(t: Token, ourDrafter: Drafter | undefined): Party | undefined {
  if (t.by) return t.by;
  const slot = t.step === undefined ? undefined : DRAFT_ORDER[t.step - 1];
  if (!slot || !ourDrafter) return undefined;
  return slot.drafter === ourDrafter ? "us" : "them";
}

function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K | undefined): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    if (key !== undefined) groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
}

function findProblems(tokens: readonly Token[], lockedOut: Lockouts, ourDrafter: Drafter | undefined): Problem[] {
  const problems: Problem[] = [];
  const add = (code: ProblemCode, message: string, about: readonly Token[]) =>
    problems.push({ code, message, tokenIds: about.map((t) => t.id) });
  const counted = tokens.filter((t) => t.as !== undefined);
  const settled = counted.filter(isSettled);
  const party = (t: Token) => partyOfToken(t, ourDrafter);

  if (!ourDrafter && counted.some((t) => t.by && t.step !== undefined) && !inferOurDrafter(counted)) {
    const labelled = counted.filter((t) => t.by && t.step !== undefined);
    add("pick-order", "The slots disagree about which team picks first. Set the pick order, or fix a slot.", labelled);
  }

  for (const [champion, uses] of groupBy(counted, (t) => t.champion)) {
    const sure = uses.filter(isSettled);
    if (sure.length > 1) add("champion-twice", `${champion} is used ${sure.length === 2 ? "twice" : `${sure.length} times`}.`, sure);
    else if (sure.length === 1 && uses.length > 1) {
      add("champion-twice", `${champion} is a maybe, but it's already ${sure[0]?.as === "ban" ? "banned" : "picked"}.`, uses);
    }
  }

  for (const [step, uses] of groupBy(counted, (t) => t.step)) {
    const names = [...new Set(uses.map((t) => t.champion))];
    if (names.length > 1 && uses.some(isSettled)) {
      add("step-twice", `${list(names)} are ${names.length > 2 ? "all" : "both"} at ${slotLabel(step)}.`, uses);
    }
  }

  for (const t of counted) {
    const slot = t.step === undefined ? undefined : DRAFT_ORDER[t.step - 1];
    if (!slot) continue;
    const label = slotLabel(slot.step);
    const type = t.as === "ban" ? "ban" : "pick";
    if (slot.type !== type) add("wrong-type", `${t.champion} is a ${t.as}, but ${label} is a ${slot.type} slot.`, [t]);
    if (ourDrafter && t.by) {
      const owner = slot.drafter === ourDrafter ? "us" : "them";
      if (owner !== t.by) {
        const team = { us: "ours", them: "theirs" };
        add("wrong-team", `${t.champion} is ${team[t.by]}, but ${label} is ${team[owner]}.`, [t]);
      }
    }
  }

  for (const t of counted) {
    const by = party(t);
    const lockedFor = (p: Party) => lockedOut[p].includes(t.champion);
    if (t.as === "ban") {
      if (lockedFor("us") && lockedFor("them")) add("fearless-ban", `${t.champion} is already locked by Fearless, so this ban does nothing.`, [t]);
    } else if (by ? lockedFor(by) : lockedFor("us") && lockedFor("them")) {
      add("fearless-pick", `${by ? `${TEAM[by]} can't pick ${t.champion}` : `Nobody can pick ${t.champion}`}: it was picked earlier in the series.`, [t]);
    }
  }

  for (const by of ["us", "them"] as const) {
    for (const as of ["pick", "ban"] as const) {
      const uses = settled.filter((t) => t.as === as && party(t) === by);
      if (uses.length > 5) add("too-many", `${TEAM[by]} have ${uses.length} ${as}s. A team gets 5.`, uses);
    }
  }

  const ours = settled.filter((t) => t.as === "pick" && party(t) === "us");
  for (const [role, uses] of groupBy(ours, (t) => t.role)) {
    const names = [...new Set(uses.map((t) => t.champion))];
    if (names.length > 1) add("same-role", `${list(names)} are ${names.length > 2 ? "all" : "both"} our ${role}.`, uses);
  }
  return problems;
}

// ---- the whole reading ----------------------------------------------------------------------

export interface PickRead {
  token: Token;
  role?: Role;
  /** "usual" means the role comes from match data, not from the coach. */
  roleFrom?: "label" | "usual";
}

export interface CompTag {
  tag: ResolvedTag;
  champions: ChampionId[];
}

export interface TeamRead {
  picks: PickRead[];
  bans: Token[];
  /** Core tags across the picks, most champions first. */
  tags: CompTag[];
  /** Wanted tags that no pick has as a core tag, with the picks that have a little of it. */
  missing: { tag: TagDef; minor: ChampionId[] }[];
}

export interface Reading {
  container: Container;
  /** "waiting" means something it continues from is turned off. */
  status: "read" | "off" | "waiting";
  resolved: Resolved;
  ourDrafter?: Drafter;
  /** Where the pick order came from. */
  drafterFrom?: "set" | "labels";
  counts: TokenCounts;
  us: TeamRead;
  them: TeamRead;
  /** Picks and bans with no team. */
  noTeam: Token[];
  maybes: Token[];
  /** No pick, ban or maybe label, so they don't count. */
  uncounted: Token[];
  problems: Problem[];
}

const bySlot = (a: Token, b: Token) => (a.step ?? 99) - (b.step ?? 99);

function readTeam(tokens: readonly Token[], facts: ChampionFacts): TeamRead {
  const picks = tokens
    .filter((t) => t.as === "pick")
    .sort(bySlot)
    .map((token): PickRead => {
      if (token.role) return { token, role: token.role, roleFrom: "label" };
      const role = facts.usualRole(token.champion);
      return role ? { token, role, roleFrom: "usual" } : { token };
    });

  const champions = [...new Set(picks.map((p) => p.token.champion))];
  const found = new Map<string, CompTag>();
  const minor = new Map<string, ChampionId[]>();
  for (const champion of champions) {
    for (const tag of facts.tagsOf(champion)) {
      if (!tag.core) minor.set(tag.id, [...(minor.get(tag.id) ?? []), champion]);
      else if (found.has(tag.id)) found.get(tag.id)?.champions.push(champion);
      else found.set(tag.id, { tag, champions: [champion] });
    }
  }
  return {
    picks,
    bans: tokens.filter((t) => t.as === "ban").sort(bySlot),
    tags: [...found.values()].sort((a, b) => b.champions.length - a.champions.length),
    missing: picks.length === 0 ? [] : facts.wanted.filter((t) => !found.has(t.id)).map((tag) => ({ tag, minor: minor.get(tag.id) ?? [] })),
  };
}

export function readContainer(
  data: LabData,
  id: string,
  facts: ChampionFacts,
  links: Continuations = continuations(data),
): Reading | undefined {
  const container = data.containers[id];
  if (!container || container.removed) return undefined;

  const resolved = resolveContainer(data, id, links);
  const { tokens } = resolved;
  const ourDrafter = resolved.ourDrafter ?? inferOurDrafter(tokens.filter((t) => t.as !== undefined));
  const of = (by: Party | undefined) => tokens.filter((t) => isSettled(t) && partyOfToken(t, ourDrafter) === by);

  const problems = findProblems(tokens, resolved.lockedOut, ourDrafter);
  const arrows = links.ignored.filter((i) => i.reason !== "not-container" && data.lines[i.lineId]?.toId === id);
  for (const { lineId, reason } of arrows) {
    const from = data.containers[data.lines[lineId]?.fromId ?? ""]?.name ?? "another container";
    problems.push(
      reason === "loop"
        ? { code: "loop", message: `The arrow from ${from} makes a loop, so it isn't read.`, tokenIds: [], lineId }
        : { code: "second-parent", message: `The arrow from ${from} isn't read: this already continues from another container.`, tokenIds: [], lineId },
    );
  }

  const blocked = resolved.path.slice(0, -1).some((p) => data.containers[p]?.enabled === false);
  return {
    container,
    status: !container.enabled ? "off" : blocked ? "waiting" : "read",
    resolved,
    ourDrafter,
    drafterFrom: resolved.ourDrafter ? "set" : ourDrafter ? "labels" : undefined,
    counts: countTokens(tokens.map((t) => ({ ...t, by: partyOfToken(t, ourDrafter) }))),
    us: readTeam(of("us"), facts),
    them: readTeam(of("them"), facts),
    noTeam: of(undefined).sort(bySlot),
    maybes: tokens.filter((t) => t.as === "maybe").sort(bySlot),
    uncounted: tokens.filter((t) => t.as === undefined),
    problems,
  };
}

/**
 * The same for any two containers that reach the same draft: who has picked and banned what, and
 * what Fearless has locked. Slots, order and position don't change it. Empty when nothing counts.
 */
export function draftKey(reading: Reading): string {
  const { resolved, ourDrafter } = reading;
  const used = resolved.tokens
    .filter((t) => t.as !== undefined)
    .map((t) => [partyOfToken(t, ourDrafter) ?? "?", t.as, t.champion].join(":"));
  if (used.length === 0) return "";
  const locked = (["us", "them"] as const).flatMap((p) => resolved.lockedOut[p].map((c) => `${p}:locked:${c}`));
  return [...new Set([...used, ...locked])].sort().join("|");
}
