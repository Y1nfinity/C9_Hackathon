import type { Container, Line, Playbook, Token } from "@c9/model";
import { describe, expect, it } from "vitest";
import { matchBranch } from "./branch";
import { NO_LOCKOUTS } from "./draft";
import { branchesOf, promotable, transpositions } from "./playbook";
import { type ChampionFacts, type LabData, readContainer } from "./reading";

const facts: ChampionFacts = { tagsOf: () => [], usualRole: () => undefined, wanted: [] };

const box = (id: string, more: Partial<Container> = {}): Container => ({ id, name: id, enabled: true, lockedOut: { us: [], them: [] }, ...more });
const arrow = (fromId: string, toId: string, more: Partial<Line> = {}): Line => ({ id: `${fromId}>${toId}`, fromId, toId, trigger: { kind: "always" }, ...more });
const tok = (containerId: string, champion: string, more: Partial<Token> = {}): Token => ({ id: `${containerId}:${champion}`, champion, containerId, ...more });
const lab = (containers: Container[], lines: Line[], tokens: Token[] = []): LabData => ({
  containers: Object.fromEntries(containers.map((c) => [c.id, c])),
  lines: Object.fromEntries(lines.map((l) => [l.id, l])),
  tokens: Object.fromEntries(tokens.map((t) => [t.id, t])),
});
const book = (rootContainerId: string): Playbook => ({ id: "p", name: "G2", seriesId: "s", gameNumber: 2, rootContainerId, mainLine: [rootContainerId] });

// A opening; B if they ban Orianna; C if Orianna is open at B1; D continues from C.
const theyBanOri = { kind: "banned", champion: "Orianna", by: "them" } as const;
const oriOpen = { kind: "open-at", champion: "Orianna", step: 7 } as const;
const tree = (more: { A?: Partial<Container>; C?: Partial<Container> } = {}) =>
  lab(
    [box("A", { ourDrafter: "first", ...more.A }), box("B"), box("C", more.C), box("D"), box("Other")],
    [arrow("A", "B", { trigger: theyBanOri, note: "plan B" }), arrow("A", "C", { trigger: oriOpen }), arrow("C", "D")],
    [
      tok("A", "Azir", { by: "us", as: "ban", step: 1 }),
      tok("A", "Vi", { by: "them", as: "ban", step: 2 }),
      tok("B", "Syndra", { by: "us", as: "pick", step: 7 }),
      tok("C", "Orianna", { by: "us", as: "pick", step: 7 }),
      tok("C", "Lulu", { as: "pick", step: 11 }), // no team label: B3 is ours because we draft first
      tok("C", "Kalista"), // unlabelled: not counted
      tok("D", "Rell", { by: "us", as: "maybe" }),
    ],
  );

describe("promotable", () => {
  it("takes the selected container that nothing else selected sits above, with everything below it", () => {
    const check = promotable(tree(), ["A", "D"]);
    expect(check.ok && check.rootId).toBe("A");
    expect(check.ok && [...check.containerIds].sort()).toEqual(["A", "B", "C", "D"]);
  });

  it("refuses two separate trees", () => {
    const check = promotable(tree(), ["B", "Other"]);
    expect(check.ok).toBe(false);
    expect(!check.ok && check.problems.map((p) => p.code)).toEqual(["two-roots"]);
  });

  it("refuses an empty selection and a root that's off", () => {
    expect(promotable(tree(), []).ok).toBe(false);
    const off = promotable(tree({ A: { enabled: false } }), ["A"]);
    expect(!off.ok && off.problems[0]?.code).toBe("root-off");
  });

  it("leaves out a container that's off, with what continues from it, and says so", () => {
    const check = promotable(tree({ C: { enabled: false } }), ["A"]);
    expect(check.ok && [...check.containerIds].sort()).toEqual(["A", "B"]);
    expect(check.ok && check.notes.map((n) => n.code)).toEqual(["off"]);
  });

  it("notes an arrow into the tree that isn't read", () => {
    const data = tree();
    data.lines["B>C"] = arrow("B", "C"); // C already continues from A
    const check = promotable(data, ["A"]);
    expect(check.ok && check.notes.map((n) => n.code)).toEqual(["ignored-arrow"]);
  });

  it("allows a root that continues from something outside the selection, and says what it starts from", () => {
    const check = promotable(tree(), ["C"]);
    expect(check.ok && check.rootId).toBe("C");
    expect(check.ok && check.notes.map((n) => n.code)).toEqual(["starts-from"]);
  });
});

describe("branchesOf", () => {
  it("makes one branch per container: the root on 'always', the rest on their arrow's trigger", () => {
    const branches = branchesOf(tree(), book("A"));
    expect(branches.map((b) => [b.id, b.parentId, b.trigger.kind])).toEqual([
      ["A", null, "always"],
      ["B", "A", "banned"],
      ["C", "A", "open-at"],
      ["D", "C", "always"],
    ]);
    expect(branches.find((b) => b.id === "B")).toMatchObject({ lineId: "A>B", note: "plan B" });
  });

  it("plans each container's own counted tokens, by team", () => {
    const c = branchesOf(tree(), book("A")).find((b) => b.id === "C");
    expect(c?.response).toEqual([
      { champion: "Orianna", by: "us", as: "pick", step: 7 },
      { champion: "Lulu", by: "us", as: "pick", step: 11 },
    ]);
    const d = branchesOf(tree(), book("A")).find((b) => b.id === "D");
    expect(d?.response).toEqual([{ champion: "Rell", by: "us", as: "maybe" }]);
  });

  it("gives the root everything it holds, inherited tokens too", () => {
    const root = branchesOf(tree(), book("C"))[0];
    expect(root?.response.map((t) => t.champion)).toEqual(["Azir", "Vi", "Orianna", "Lulu"]);
  });

  it("is empty when the root is gone", () => {
    expect(branchesOf(tree(), book("Nope"))).toEqual([]);
  });

  it("feeds matchBranch: banning Orianna follows B and breaks C and below", () => {
    const board = {
      ourDrafter: "first" as const,
      lockedOut: NO_LOCKOUTS,
      actions: [
        { step: 1, drafter: "first" as const, type: "ban" as const, champion: "Azir" },
        { step: 2, drafter: "second" as const, type: "ban" as const, champion: "Orianna" },
      ],
    };
    const m = matchBranch(branchesOf(tree(), book("A")), board);
    expect(m.current.map((b) => b.id)).toEqual(["B"]);
    expect(m.broken.map((b) => b.id).sort()).toEqual(["C", "D"]);
  });

  it("keeps planned picks with our team when pick order flips for the next game", () => {
    const flipped = tree({ A: { ourDrafter: "second" } });
    // Lulu sits at B3 with no team label: with us drafting second, B3 is theirs.
    const c = branchesOf(flipped, book("A")).find((b) => b.id === "C");
    expect(c?.response.find((t) => t.champion === "Orianna")?.by).toBe("us");
    expect(c?.response.find((t) => t.champion === "Lulu")?.by).toBe("them");
  });
});

describe("transpositions", () => {
  it("groups containers that reach the same draft", () => {
    const data = lab(
      [box("X"), box("Y"), box("Z")],
      [],
      [tok("X", "Azir", { by: "us", as: "pick", step: 7 }), tok("Y", "Azir", { by: "us", as: "pick", step: 10 }), tok("Z", "Vi", { by: "us", as: "pick" })],
    );
    const readings = ["X", "Y", "Z"].flatMap((id) => readContainer(data, id, facts) ?? []);
    expect(transpositions(readings)).toEqual([["X", "Y"]]);
  });
});
