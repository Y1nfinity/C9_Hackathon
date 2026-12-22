import { describe, expect, it } from "vitest";
import type { Board, Branch, ChampionId, DraftAction, Drafter, PlannedToken, Trigger } from "@c9/model";
import { evaluateTrigger, matchBranch, planProgress, tokenState } from "./branch";
import { applyAction, NO_LOCKOUTS } from "./draft";
import { stepAt } from "./draftOrder";

function emptyBoard(overrides: Partial<Board> = {}): Board {
  return { id: "b1", ourSide: "blue", ourDrafter: "first", actions: [], lockedOut: NO_LOCKOUTS, ...overrides };
}

function act(step: number, champion: ChampionId | null): DraftAction {
  const s = stepAt(step);
  return { step, drafter: s.drafter, type: s.type, champion };
}

/** Fill steps 1..n in order (null = skipped ban). */
function play(board: Board, champions: ReadonlyArray<ChampionId | null>): Board {
  return champions.reduce<Board>((b, champ, i) => {
    const res = applyAction(b, act(i + 1, champ));
    if (!res.ok) throw new Error(`step ${i + 1} rejected: ${res.error.code}`);
    return res.board;
  }, board);
}

// Steps 1-6 bans (first, second, first, second, first, second), 7-12 picks B1 R1 R2 B2 B3 R3.
const PHASE1_BANS: ChampionId[] = ["Leblanc", "Kalista", "Rumble", "Vi", "Corki", "Rell"]; // no Azir or Orianna: tests use them

function branch(id: string, trigger: Trigger, parentId: string | null = null, response: PlannedToken[] = []): Branch {
  return { id, parentId, trigger, response, evidence: [] };
}

function playbook(...branches: Branch[]): Branch[] {
  return branches;
}

const ids = (bs: Branch[]) => bs.map((b) => b.id).sort();

describe("evaluateTrigger", () => {
  it("always is met, even on an empty board", () => {
    expect(evaluateTrigger({ kind: "always" }, emptyBoard())).toBe("met");
  });

  it("does not resolve triggers from speculative actions after a gap", () => {
    const board = emptyBoard({ actions: [act(8, "Azir")] });

    expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "them" }, board)).toBe("pending");
    expect(evaluateTrigger({ kind: "open-at", champion: "Orianna", step: 2 }, board)).toBe("pending");
  });

  it("treats a skipped ban as an occupied step when evaluating a contiguous prefix", () => {
    const board = emptyBoard({ actions: [act(1, null)] });

    expect(evaluateTrigger({ kind: "open-at", champion: "Orianna", step: 2 }, board)).toBe("met");
  });

  describe("banned", () => {
    it("is pending before the champion is used", () => {
      expect(evaluateTrigger({ kind: "banned", champion: "Azir" }, emptyBoard())).toBe("pending");
    });

    it("is met when either team bans it and no team is named", () => {
      const board = play(emptyBoard(), ["Orianna", "Azir"]); // step 2 = second drafter
      expect(evaluateTrigger({ kind: "banned", champion: "Azir" }, board)).toBe("met");
    });

    it("resolves us/them through the board's drafter", () => {
      // We draft second, so step 2's ban is ours.
      const board = play(emptyBoard({ ourDrafter: "second" }), ["Orianna", "Azir"]);
      expect(evaluateTrigger({ kind: "banned", champion: "Azir", by: "us" }, board)).toBe("met");
      expect(evaluateTrigger({ kind: "banned", champion: "Azir", by: "them" }, board)).toBe("broken");
    });

    it("is broken when the champion is picked instead", () => {
      const board = play(emptyBoard(), [...PHASE1_BANS, "Azir"]);
      expect(evaluateTrigger({ kind: "banned", champion: "Azir" }, board)).toBe("broken");
    });

    it("is broken when the named team has no bans left", () => {
      // After step 15 the second drafter (them, since we're first) has no bans left.
      const board = play(emptyBoard(), [
        ...PHASE1_BANS,
        "KSante", "Sejuani", "Orianna", "Varus", "Nautilus", "Gnar",
        "Ashe", "Renata", "Taliyah",
      ]);
      expect(evaluateTrigger({ kind: "banned", champion: "Jayce", by: "them" }, board)).toBe("broken");
      expect(evaluateTrigger({ kind: "banned", champion: "Jayce", by: "us" }, board)).toBe("pending");
    });
  });

  describe("picked", () => {
    it("is pending before the champion is used", () => {
      expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "them" }, emptyBoard())).toBe("pending");
    });

    it("is met when the named team picks it", () => {
      const board = play(emptyBoard(), [...PHASE1_BANS, "KSante", "Azir"]); // step 8 = R1 = them
      expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "them" }, board)).toBe("met");
    });

    it("is broken when the other team picks it", () => {
      const board = play(emptyBoard(), [...PHASE1_BANS, "Azir"]); // step 7 = B1 = us
      expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "them" }, board)).toBe("broken");
    });

    it("is broken when the champion is banned", () => {
      const board = play(emptyBoard(), ["Azir"]);
      expect(evaluateTrigger({ kind: "picked", champion: "Azir" }, board)).toBe("broken");
    });

    it("is broken when Fearless locks the champion for the named team", () => {
      const board = emptyBoard({ lockedOut: { us: [], them: ["Azir"] } });
      expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "them" }, board)).toBe("broken");
      expect(evaluateTrigger({ kind: "picked", champion: "Azir", by: "us" }, board)).toBe("pending");
      expect(evaluateTrigger({ kind: "picked", champion: "Azir" }, board)).toBe("pending");
    });

    it("is broken when the named team has no picks left", () => {
      const board = play(emptyBoard(), [
        ...PHASE1_BANS,
        "KSante", "Sejuani", "Orianna", "Varus", "Nautilus", "Gnar",
        "Ashe", "Renata", "Taliyah", "Jayce",
        "Ezreal", "Maokai", "Alistar",
      ]); // steps 1-19 done; only R5 (them) remains
      expect(evaluateTrigger({ kind: "picked", champion: "Ahri", by: "us" }, board)).toBe("broken");
      expect(evaluateTrigger({ kind: "picked", champion: "Ahri", by: "them" }, board)).toBe("pending");
    });
  });

  describe("open-at", () => {
    it("is pending before the step is reached", () => {
      const board = play(emptyBoard(), ["Orianna"]);
      expect(evaluateTrigger({ kind: "open-at", champion: "Azir", step: 7 }, board)).toBe("pending");
    });

    it("is met when the step is reached and the champion is unused", () => {
      const board = play(emptyBoard(), PHASE1_BANS);
      expect(evaluateTrigger({ kind: "open-at", champion: "Azir", step: 7 }, board)).toBe("met");
    });

    it("stays met once the step has passed, even if the champion is taken at that step", () => {
      const board = play(emptyBoard(), [...PHASE1_BANS.slice(1), "Orianna", "Azir"]); // Azir picked at step 7
      expect(evaluateTrigger({ kind: "open-at", champion: "Azir", step: 7 }, board)).toBe("met");
    });

    it("is broken when the champion is used before the step", () => {
      const board = play(emptyBoard(), ["Azir"]);
      expect(evaluateTrigger({ kind: "open-at", champion: "Azir", step: 7 }, board)).toBe("broken");
    });

    it("treats skipped bans as steps taken", () => {
      const board = play(emptyBoard(), [null, null, null, null, null, null]);
      expect(evaluateTrigger({ kind: "open-at", champion: "Azir", step: 7 }, board)).toBe("met");
    });
  });
});

describe("matchBranch", () => {
  // Root (always) -> "they ban Azir" -> "Orianna open at R3 (step 12)".
  //               \-> "they pick Azir"
  const root = branch("root", { kind: "always" });
  const theyBanAzir = branch("ban-azir", { kind: "banned", champion: "Azir", by: "them" }, "root");
  const oriOpen = branch("ori-open", { kind: "open-at", champion: "Orianna", step: 12 }, "ban-azir");
  const theyPickAzir = branch("pick-azir", { kind: "picked", champion: "Azir", by: "them" }, "root");
  const pb = playbook(root, theyBanAzir, oriOpen, theyPickAzir);

  it("keeps later speculative picks from making a branch live but still blocks used responses", () => {
    const speculative = branch(
      "speculative",
      { kind: "picked", champion: "Azir", by: "them" },
      null,
      [{ step: 12, by: "us", as: "pick", champion: "Azir" }], // ours; they took it at R1,
    );
    const board = emptyBoard({ actions: [act(8, "Azir")] });
    const match = matchBranch(playbook(speculative), board);

    expect(ids(match.pending)).toEqual(["speculative"]);
    expect(match.live).toEqual([]);
    expect(ids(match.blockedResponse)).toEqual(["speculative"]);
  });

  it("on an empty board only the root is live", () => {
    const m = matchBranch(pb, emptyBoard());
    expect(ids(m.live)).toEqual(["root"]);
    expect(ids(m.current)).toEqual(["root"]);
    expect(ids(m.pending)).toEqual(["ban-azir", "ori-open", "pick-azir"]);
    expect(m.broken).toEqual([]);
  });

  it("follows a branch and breaks its sibling", () => {
    const board = play(emptyBoard(), ["Rumble", "Azir"]); // they (second) ban Azir at step 2
    const m = matchBranch(pb, board);
    expect(ids(m.live)).toEqual(["ban-azir", "root"]);
    expect(ids(m.current)).toEqual(["ban-azir"]);
    expect(ids(m.pending)).toEqual(["ori-open"]);
    expect(ids(m.broken)).toEqual(["pick-azir"]);
  });

  it("goes three levels deep when the grandchild's condition is met", () => {
    const board = play(emptyBoard(), [
      "Rumble", "Azir", "Corki", "Vi", "Kalista", "Rell",
      "KSante", "Sejuani", "Taliyah", "Varus", "Nautilus", // steps 7-11; Orianna still open at 12
    ]);
    const m = matchBranch(pb, board);
    expect(ids(m.live)).toEqual(["ban-azir", "ori-open", "root"]);
    expect(ids(m.current)).toEqual(["ori-open"]);
  });

  it("breaks a whole subtree when a parent breaks", () => {
    const board = play(emptyBoard(), ["Azir"]); // we ban Azir: "they ban Azir" can never happen
    const m = matchBranch(pb, board);
    expect(ids(m.broken)).toEqual(["ban-azir", "ori-open", "pick-azir"]);
    expect(ids(m.current)).toEqual(["root"]);
  });

  it("flags a live or pending branch whose response is already taken", () => {
    const respondWithOri = branch("ori", { kind: "banned", champion: "Azir", by: "them" }, null, [
      { step: 7, by: "us", as: "pick", champion: "Orianna" },
    ]);
    const board = play(emptyBoard(), ["Orianna", "Azir"]); // Orianna banned at step 1
    const m = matchBranch(playbook(respondWithOri), board);
    expect(ids(m.live)).toEqual(["ori"]);
    expect(ids(m.blockedResponse)).toEqual(["ori"]);
  });

  it("flags a response pick that Fearless locks for us", () => {
    const b = branch("lux", { kind: "always" }, null, [{ step: 7, by: "us", as: "pick", champion: "Lux" }]);
    const board = emptyBoard({ lockedOut: { us: ["Lux"], them: ["Lux"] } });
    expect(ids(matchBranch(playbook(b), board).blockedResponse)).toEqual(["lux"]);
  });

  it("does not flag responses of broken branches", () => {
    const b = branch("x", { kind: "picked", champion: "Azir", by: "them" }, null, [
      { step: 7, by: "us", as: "pick", champion: "Azir" },
    ]);
    const board = play(emptyBoard(), ["Azir"]);
    const m = matchBranch(playbook(b), board);
    expect(ids(m.broken)).toEqual(["x"]);
    expect(m.blockedResponse).toEqual([]);
  });

  it("reports branches with a missing parent or a cycle as invalid", () => {
    const orphan = branch("orphan", { kind: "always" }, "nope");
    const a = branch("a", { kind: "always" }, "b");
    const b = branch("b", { kind: "always" }, "a");
    const m = matchBranch(playbook(root, orphan, a, b), emptyBoard());
    expect(ids(m.invalid)).toEqual(["a", "b", "orphan"]);
    expect(ids(m.live)).toEqual(["root"]);
  });

  it("puts every branch in exactly one of live, pending, broken or invalid", () => {
    const board = play(emptyBoard(), ["Rumble", "Azir"]);
    const m = matchBranch(pb, board);
    const all = [...m.live, ...m.pending, ...m.broken, ...m.invalid].map((x) => x.id).sort();
    expect(all).toEqual(ids(pb));
  });

  it("works the same when we draft second", () => {
    // We are second; "they" are now the first drafter. They ban Azir at step 1.
    const board = play(emptyBoard({ ourDrafter: "second" as Drafter }), ["Azir"]);
    const m = matchBranch(pb, board);
    expect(ids(m.current)).toEqual(["ban-azir"]);
  });

  it("keeps a planned pick with its team when we draft second", () => {
    // Lux is locked for us only (Soft Fearless). The plan names us, so it stays blocked whoever drafts first.
    const b = branch("lux", { kind: "always" }, null, [{ by: "us", as: "pick", champion: "Lux" }]);
    const locks = { us: ["Lux"], them: [] };
    expect(ids(matchBranch(playbook(b), emptyBoard({ lockedOut: locks, ourDrafter: "second" })).blockedResponse)).toEqual(["lux"]);
    const theirs = branch("lux", { kind: "always" }, null, [{ by: "them", as: "pick", champion: "Lux" }]);
    expect(matchBranch(playbook(theirs), emptyBoard({ lockedOut: locks, ourDrafter: "second" })).blockedResponse).toEqual([]);
  });

  it("doesn't flag a planned ban on a locked champion", () => {
    const b = branch("ban", { kind: "always" }, null, [{ by: "us", as: "ban", champion: "Lux" }]);
    expect(matchBranch(playbook(b), emptyBoard({ lockedOut: { us: ["Lux"], them: ["Lux"] } })).blockedResponse).toEqual([]);
  });
});

describe("following the plan", () => {
  const ban = (champion: ChampionId, by: "us" | "them" = "us", step?: number): PlannedToken => ({ champion, by, as: "ban", ...(step ? { step } : {}) });
  const pick = (champion: ChampionId, by: "us" | "them" = "us", as: "pick" | "maybe" = "pick"): PlannedToken => ({ champion, by, as });

  it("a planned move made exactly is done, not blocked", () => {
    const b = branch("r", { kind: "always" }, null, [ban("Azir", "us", 1)]);
    const board = play(emptyBoard(), ["Azir"]);
    expect(tokenState(b.response[0] as PlannedToken, board)).toBe("done");
    expect(matchBranch([b], board).blockedResponse).toEqual([]);
  });

  it("is done when taken a slot early", () => {
    const board = play(emptyBoard(), [...PHASE1_BANS, "Orianna"]); // we pick Orianna at B1, not B2 as planned
    expect(tokenState({ champion: "Orianna", by: "us", as: "pick", step: 10 }, board)).toBe("done");
  });

  it("is blocked when the other team takes it, or it was banned instead of picked", () => {
    const board = play(emptyBoard(), [...PHASE1_BANS, "Azir", "Orianna"]); // R1 (them) picks Orianna
    expect(tokenState(pick("Orianna"), board)).toBe("blocked");
    const banned = play(emptyBoard(), ["Orianna"]); // we banned it
    expect(tokenState(pick("Orianna"), banned)).toBe("blocked");
  });

  it("counts a maybe as done once we pick it", () => {
    const board = play(emptyBoard(), [...PHASE1_BANS, "Orianna"]);
    expect(tokenState(pick("Orianna", "us", "maybe"), board)).toBe("done");
  });

  it("is blocked when Fearless locks a planned pick, and open otherwise", () => {
    const board = emptyBoard({ lockedOut: { us: ["Lux"], them: [] } });
    expect(tokenState(pick("Lux"), board)).toBe("blocked");
    expect(tokenState(pick("Lux", "them"), board)).toBe("open");
    expect(tokenState(ban("Lux"), board)).toBe("open");
  });

  it("splits a branch's plan into done, blocked and open", () => {
    const b = branch("r", { kind: "always" }, null, [ban("Azir"), pick("Orianna"), pick("Lux")]);
    const board = play(emptyBoard({ lockedOut: { us: ["Lux"], them: [] } }), ["Azir"]);
    const p = planProgress(b, board);
    expect([p.done, p.blocked, p.open].map((xs) => xs.map((t) => t.champion))).toEqual([["Azir"], ["Lux"], ["Orianna"]]);
  });
});
