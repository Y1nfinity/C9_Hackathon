import type { Container, Line, ResolvedTag, TagDef, Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import { compareReadings } from "./compare";
import { type ChampionFacts, continuations, draftKey, type LabData, readContainer, resolveContainer } from "./reading";
import { fromBoard, toBoard } from "./tidy";
import { versionsOf } from "./versions";

// ---- helpers --------------------------------------------------------------------------------

const def = (id: string, label = id): TagDef => ({ id, label, source: "kit" });
const tag = (id: string, core = true): ResolvedTag => ({ ...def(id), core });
const TAGS: Record<string, ResolvedTag[]> = {
  Sejuani: [tag("engage"), tag("frontline")],
  Rell: [tag("engage")],
  Lulu: [tag("disengage"), tag("frontline", false)],
};
const facts: ChampionFacts = {
  tagsOf: (c) => TAGS[c] ?? [],
  usualRole: (c) => (c === "Orianna" ? "mid" : undefined),
  wanted: [def("engage"), def("frontline"), def("disengage")],
};

type Labels = Partial<Omit<Token, "id" | "champion" | "containerId">>;
/** Tokens for one container, as ["Orianna", labels]. Ids are "A:Orianna", then "A:Orianna2". */
function tokens(containerId: string, ...list: [string, Labels?][]): Record<string, Token> {
  const out: Record<string, Token> = {};
  for (const [champion, labels] of list) {
    let id = `${containerId}:${champion}`;
    while (out[id]) id += "2";
    out[id] = { id, champion, containerId, ...labels };
  }
  return out;
}
const box = (id: string, more: Partial<Container> = {}): Container => ({ id, name: id, enabled: true, lockedOut: { us: [], them: [] }, ...more });
const arrow = (fromId: string, toId: string, more: Partial<Line> = {}): Line => ({ id: `${fromId}>${toId}`, fromId, toId, trigger: { kind: "always" }, ...more });
const lab = (containers: Container[], lines: Line[], ...all: Record<string, Token>[]): LabData => ({
  containers: Object.fromEntries(containers.map((c) => [c.id, c])),
  lines: Object.fromEntries(lines.map((l) => [l.id, l])),
  tokens: Object.assign({}, ...all) as Record<string, Token>,
});
/** Read one container on its own. */
function read(list: [string, Labels?][], more: Partial<Container> = {}) {
  const r = readContainer(lab([box("A", more)], [], tokens("A", ...list)), "A", facts);
  if (!r) throw new Error("no reading");
  return r;
}
const codes = (list: [string, Labels?][], more?: Partial<Container>) => read(list, more).problems.map((p) => p.code);

const usPick = (more: Labels = {}): Labels => ({ by: "us", as: "pick", ...more });
const themPick = (more: Labels = {}): Labels => ({ by: "them", as: "pick", ...more });
const maybe = (more: Labels = {}): Labels => ({ by: "us", as: "maybe", ...more });
const B1 = 7, R1 = 8, B2 = 10, B3 = 11, R3 = 12; // prettier-ignore

// ---- continuing -----------------------------------------------------------------------------

describe("continuations", () => {
  const boxes = { A: box("A"), B: box("B"), C: box("C") };
  const run = (...lines: Line[]) => continuations({ containers: boxes, lines: Object.fromEntries(lines.map((l) => [l.id, l])) });

  it("takes the first arrow into a container and reports the rest", () => {
    const r = run(arrow("A", "C"), arrow("B", "C"));
    expect(r.parentOf.get("C")).toEqual({ parentId: "A", lineId: "A>C" });
    expect(r.ignored).toEqual([{ lineId: "B>C", reason: "second-parent" }]);
  });

  it("ignores the arrow that closes a loop, and an arrow to itself", () => {
    expect(run(arrow("A", "B"), arrow("B", "C"), arrow("C", "A")).ignored).toEqual([{ lineId: "C>A", reason: "loop" }]);
    expect(run(arrow("A", "A")).ignored).toEqual([{ lineId: "A>A", reason: "loop" }]);
  });

  it("skips deleted arrows and arrows from old boards", () => {
    const r = run(arrow("A", "B", { removed: true }), arrow("board", "B"));
    expect(r.parentOf.size).toBe(0);
    expect(r.ignored).toEqual([{ lineId: "board>B", reason: "not-container" }]);
  });

  it("frees the child when the first arrow is deleted", () => {
    expect(run(arrow("A", "C", { removed: true }), arrow("B", "C")).parentOf.get("C")?.parentId).toBe("B");
  });
});

describe("resolveContainer", () => {
  it("merges from the root down, skipping deleted tokens", () => {
    const gone = tokens("A", ["Vi", usPick()]);
    (gone["A:Vi"] as Token).removed = true;
    const data = lab([box("A"), box("B"), box("C")], [arrow("A", "B"), arrow("B", "C")], gone, tokens("A", ["Azir", themPick()]), tokens("B", ["Ahri", usPick()]), tokens("C", ["Rell", usPick()]));
    const r = resolveContainer(data, "C");
    expect(r.path).toEqual(["A", "B", "C"]);
    expect(r.tokens.map((t) => t.champion)).toEqual(["Azir", "Ahri", "Rell"]);
    expect(r.inherited.map((t) => t.champion)).toEqual(["Azir", "Ahri"]);
  });

  it("lets the child replace the same champion or the same slot, and says so", () => {
    const data = lab(
      [box("A"), box("B")],
      [arrow("A", "B")],
      tokens("A", ["Orianna", { by: "them", as: "ban" }], ["Azir", usPick({ step: B1 })], ["Vi", usPick()]),
      tokens("B", ["Orianna", usPick({ step: B2 })], ["Ahri", usPick({ step: B1 })]),
    );
    const r = resolveContainer(data, "B");
    expect(r.tokens.map((t) => t.id)).toEqual(["A:Vi", "B:Orianna", "B:Ahri"]);
    expect(r.replaced.map((x) => [x.old.id, x.by.id])).toEqual([["A:Orianna", "B:Orianna"], ["A:Azir", "B:Ahri"]]);
  });

  it("settles role maybes when the child picks that role", () => {
    const data = lab([box("A"), box("B")], [arrow("A", "B")], tokens("A", ["Azir", maybe({ role: "mid" })], ["Ahri", maybe({ role: "mid" })], ["Vi", maybe({ role: "jungle" })]), tokens("B", ["Azir", usPick({ role: "mid" })]));
    expect(resolveContainer(data, "B").tokens.map((t) => t.id)).toEqual(["A:Vi", "B:Azir"]);
  });

  it("adds up Fearless locks, and takes settings from the nearest container that has them", () => {
    const data = lab(
      [box("A", { ourDrafter: "first", ourSide: "blue", lockedOut: { us: ["Azir"], them: [] } }), box("B", { ourSide: "red", lockedOut: { us: ["Vi"], them: ["Vi"] } })],
      [arrow("A", "B")],
    );
    expect(resolveContainer(data, "B")).toMatchObject({ lockedOut: { us: ["Azir", "Vi"], them: ["Vi"] }, ourDrafter: "first", ourSide: "red" });
  });
});

// ---- reading --------------------------------------------------------------------------------

describe("readContainer", () => {
  it("reads a half-finished idea without complaint", () => {
    const r = read([["Orianna", { as: "pick", by: "us" }], ["Vi"]]);
    expect(r.us.picks).toMatchObject([{ role: "mid", roleFrom: "usual" }]);
    expect(r.uncounted.map((t) => t.champion)).toEqual(["Vi"]);
    expect(r.problems).toEqual([]);
  });

  it("uses the set pick order, or works it out from the slots", () => {
    expect(read([["Vi", usPick({ step: B2 })]])).toMatchObject({ ourDrafter: "first", drafterFrom: "labels" });
    expect(read([["Vi", usPick()]], { ourDrafter: "second" })).toMatchObject({ ourDrafter: "second", drafterFrom: "set" });
    expect(read([["Vi", usPick()]]).ourDrafter).toBeUndefined();
  });

  it("works out the team from the slot when it isn't labelled", () => {
    const r = read([["Vi", { as: "pick", step: R1 }]], { ourDrafter: "first" });
    expect(r.them.picks).toHaveLength(1);
    expect(r.counts).toMatchObject({ theirPicks: 1, picks: 0 });
  });

  it("says off or waiting, and isn't there for a deleted container", () => {
    const data = lab([box("A", { enabled: false }), box("B"), box("C", { removed: true })], [arrow("A", "B")]);
    expect(readContainer(data, "A", facts)?.status).toBe("off");
    expect(readContainer(data, "B", facts)?.status).toBe("waiting");
    expect(readContainer(data, "C", facts)).toBeUndefined();
  });

  it("describes the comp by core tags, and says who brings a little of what's missing", () => {
    const { us } = read([["Sejuani", usPick()], ["Rell", usPick()], ["Azir", usPick()]]);
    expect(us.tags.map((t) => [t.tag.id, t.champions])).toEqual([["engage", ["Sejuani", "Rell"]], ["frontline", ["Sejuani"]]]);
    expect(us.missing).toEqual([{ tag: def("disengage"), minor: [] }]);
    expect(read([["Lulu", usPick()]]).us.missing).toEqual([{ tag: def("engage"), minor: [] }, { tag: def("frontline"), minor: ["Lulu"] }]);
    expect(read([]).us.missing).toEqual([]);
  });
});

describe("problems", () => {
  it("finds a champion used twice, but not an unlabelled copy", () => {
    expect(codes([["Vi", usPick()], ["Vi", { by: "them", as: "ban" }]])).toEqual(["champion-twice"]);
    expect(codes([["Vi", usPick()], ["Vi"]])).toEqual([]);
    expect(read([["Vi", maybe()], ["Vi", { by: "them", as: "ban" }]]).problems[0]?.message).toBe("Vi is a maybe, but it's already banned.");
    expect(codes([["Vi", maybe({ step: B2 })], ["Vi", maybe({ step: B3 })]])).toEqual([]);
  });

  it("finds two champions in one slot, unless they're all maybes", () => {
    expect(codes([["Vi", usPick({ step: B2 })], ["Azir", usPick({ step: B2 })]])).toEqual(["step-twice"]);
    expect(codes([["Vi", usPick({ step: B2 })], ["Azir", maybe({ step: B2 })]])).toEqual(["step-twice"]);
    expect(codes([["Vi", maybe({ step: B2 })], ["Azir", maybe({ step: B2 })]])).toEqual([]);
  });

  it("finds slots that disagree about who picks first", () => {
    const list: [string, Labels][] = [["Vi", usPick({ step: B2 })], ["Azir", usPick({ step: R3 })]];
    expect(codes(list)).toEqual(["pick-order"]);
    expect(codes(list, { ourDrafter: "first" })).toEqual(["wrong-team"]);
  });

  it("finds a ban in a pick slot", () => {
    expect(codes([["Vi", { by: "us", as: "ban", step: B2 }]])).toEqual(["wrong-type"]);
  });

  it("finds Fearless locks per team", () => {
    const locked = { lockedOut: { us: ["Vi"], them: [] } };
    expect(codes([["Vi", usPick()]], locked)).toEqual(["fearless-pick"]);
    expect(codes([["Vi", maybe()]], locked)).toEqual(["fearless-pick"]);
    expect(codes([["Vi", themPick()]], locked)).toEqual([]);
    expect(codes([["Vi", { as: "pick" }]], locked)).toEqual([]);
    expect(codes([["Vi", { by: "us", as: "ban" }]], { lockedOut: { us: ["Vi"], them: ["Vi"] } })).toEqual(["fearless-ban"]);
  });

  it("finds more than five picks or bans for a team", () => {
    const six = ["A", "B", "C", "D", "E", "F"];
    expect(codes(six.map((c) => [c, usPick()]))).toEqual(["too-many"]);
    expect(codes(six.map((c) => [c, { by: "them", as: "ban" }]))).toEqual(["too-many"]);
    expect(codes(six.map((c) => [c, { as: "ban" }]))).toEqual([]);
  });

  it("finds two of our picks in one role, going by labels only", () => {
    expect(codes([["Vi", usPick({ role: "jungle" })], ["Azir", usPick({ role: "jungle" })]])).toEqual(["same-role"]);
    expect(codes([["Orianna", usPick()], ["Azir", usPick({ role: "mid" })]])).toEqual([]);
    expect(codes([["Vi", themPick({ role: "jungle" })], ["Azir", themPick({ role: "jungle" })]])).toEqual([]);
  });

  it("reports arrows that aren't read on the container they point at", () => {
    const data = lab([box("A"), box("B"), box("C")], [arrow("A", "C"), arrow("B", "C"), arrow("C", "A")]);
    expect(readContainer(data, "C", facts)?.problems).toMatchObject([{ code: "second-parent", lineId: "B>C" }]);
    expect(readContainer(data, "A", facts)?.problems).toMatchObject([{ code: "loop", lineId: "C>A" }]);
    expect(readContainer(data, "B", facts)?.problems).toEqual([]);
  });

  it("names the tokens, including inherited ones", () => {
    const data = lab([box("A", { lockedOut: { us: ["Vi"], them: [] } }), box("B")], [arrow("A", "B")], tokens("A", ["Azir", usPick({ role: "mid" })]), tokens("B", ["Ahri", usPick({ role: "mid" })], ["Vi", usPick()]));
    expect(readContainer(data, "B", facts)?.problems.map((p) => [p.code, p.tokenIds])).toEqual([["fearless-pick", ["B:Vi"]], ["same-role", ["A:Azir", "B:Ahri"]]]);
  });
});

describe("draftKey", () => {
  it("matches the same draft however it was reached, and only that", () => {
    const a = read([["Vi", usPick({ step: B2 })], ["Azir", themPick({ step: R1 })]]);
    const b = read([["Azir", themPick()], ["Vi", usPick({ role: "jungle" })], ["Lulu"]]);
    expect(draftKey(a)).toBe(draftKey(b));
    expect(draftKey(a)).not.toBe(draftKey(read([["Vi", themPick()], ["Azir", usPick()]])));
    expect(draftKey(a)).not.toBe(draftKey(read([["Vi", usPick()], ["Azir", themPick()]], { lockedOut: { us: ["Ahri"], them: [] } })));
    expect(draftKey(read([["Vi"]]))).toBe("");
  });
});

// ---- versions -------------------------------------------------------------------------------

describe("versionsOf", () => {
  const names = (list: [string, Labels?][], more?: Partial<Container>) => {
    const v = versionsOf(read(list, more));
    return { ...v, list: v.list.map((x) => x.choices.map((t) => t.champion).join("+")), loose: v.loose.map((t) => t.champion), groups: v.groups.map((g) => g.label) };
  };

  it("picks one maybe per slot or role", () => {
    const v = names([["Azir", maybe({ step: B2 })], ["Ahri", maybe({ step: B2 })], ["Vi", maybe({ role: "jungle" })], ["Sejuani", maybe({ role: "jungle" })]]);
    expect(v.groups).toEqual(["B2", "our jungle"]);
    expect(v.list).toEqual(["Azir+Vi", "Azir+Sejuani", "Ahri+Vi", "Ahri+Sejuani"]);
    expect([v.count, v.exact]).toEqual([4, true]);
  });

  it("drops versions that repeat a champion, use a taken one or break Fearless", () => {
    const flex: [string, Labels][] = [["Azir", maybe({ step: B2 })], ["Vi", maybe({ step: B2 })], ["Azir", maybe({ step: B3 })], ["Lulu", maybe({ step: B3 })]];
    expect(names(flex).list).toEqual(["Azir+Lulu", "Vi+Azir", "Vi+Lulu"]);
    expect(names([...flex, ["Vi", { by: "them", as: "ban" }]]).list).toEqual(["Azir+Lulu"]);
    expect(names(flex, { lockedOut: { us: ["Lulu"], them: [] } }).list).toEqual(["Vi+Azir"]);
  });

  it("keeps the two teams' roles apart", () => {
    expect(names([["Azir", maybe({ role: "mid" })], ["Ahri", maybe({ by: "them", role: "mid" })]]).list).toEqual(["Azir+Ahri"]);
  });

  it("lists a maybe with nowhere to go, or whose slot is taken, without multiplying", () => {
    const v = names([["Azir", maybe()], ["Ahri", maybe({ step: B2 })], ["Vi", usPick({ step: B2 })], ["Rell", maybe({ step: B3 })]]);
    expect(v.loose).toEqual(["Ahri", "Azir"]);
    expect(v.list).toEqual(["Rell"]);
    expect(names([["Azir", maybe()]]).count).toBe(0);
  });

  it("lists 50 at most but counts them all, up to a limit", () => {
    const slot = (step: number, n: number): [string, Labels][] => Array.from({ length: n }, (_, i) => [`S${step}-${i}`, maybe({ step })]);
    const v = names([...slot(B1, 5), ...slot(B2, 5), ...slot(B3, 5)]);
    expect([v.list.length, v.count, v.exact]).toEqual([50, 125, true]);
    const many = names([B1, B2, B3, 18, 19, R1, 9, R3].flatMap((s) => slot(s, 10)), { ourDrafter: "first" });
    expect([many.list.length, many.count, many.exact]).toEqual([50, 10_000, false]);
  });
});

// ---- comparing and tidying -------------------------------------------------------------------

describe("compareReadings", () => {
  it("marks what isn't in every one, including a change of slot", () => {
    const rows = compareReadings([
      read([["Vi", usPick({ step: B2 })], ["Azir", usPick()]]),
      read([["Vi", usPick({ step: B3 })], ["Azir", usPick()], ["Lulu", { by: "them", as: "ban" }]]),
    ]);
    expect(rows.find((r) => r.label === "Our picks")?.cells).toEqual([
      [{ text: "B2 Vi", differs: true }, { text: "Azir", differs: false }],
      [{ text: "B3 Vi", differs: true }, { text: "Azir", differs: false }],
    ]);
    expect(rows.find((r) => r.label === "Their bans")?.cells).toEqual([[], [{ text: "Lulu", differs: true }]]);
    expect(rows.some((r) => r.label === "Our bans")).toBe(false);
  });
});

describe("tidy view", () => {
  it("lays out what has a slot and lists the rest", () => {
    const t = toBoard(read([["Vi", usPick({ step: B2, role: "jungle" })], ["Azir", usPick()], ["Ahri", themPick({ step: R1 })], ["Lulu", maybe({ step: B3 })]]));
    expect(t?.board).toMatchObject({ ourDrafter: "first", ourSide: "blue", actions: [{ step: R1, champion: "Ahri" }, { step: B2, champion: "Vi", role: "jungle" }] });
    expect(t?.leftOut.map((x) => x.champion)).toEqual(["Azir"]);
  });

  it("needs a slot and a pick order", () => {
    expect(toBoard(read([["Vi", usPick()]]))).toBeUndefined();
    expect(toBoard(read([["Vi", usPick()]], { ourDrafter: "first" }))).toBeUndefined();
  });

  it("goes there and back", () => {
    const list: [string, Labels][] = [["Nocturne", { by: "us", as: "ban", step: 1 }], ["Ahri", themPick({ step: R1 })], ["Vi", usPick({ step: B2, role: "jungle" })]];
    const board = toBoard(read(list))?.board;
    expect(board && fromBoard({ ...board, id: "x" })).toEqual(list.map(([champion, l]) => ({ champion, ...l })));
  });
});
