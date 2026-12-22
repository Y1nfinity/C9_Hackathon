import { describe, expect, it } from "vitest";
import type { Board, ChampionId, DraftAction, Drafter } from "@c9/model";
import { removeSketchAction } from "./board";
import { applyAction, fearlessLockouts, NO_LOCKOUTS, setSketchAction } from "./draft";
import { DRAFT_ORDER, stepAt } from "./draftOrder";

function emptyBoard(overrides: Partial<Board> = {}): Board {
  return {
    id: "b1",
    ourSide: "blue",
    ourDrafter: "first",
    actions: [],
    lockedOut: NO_LOCKOUTS,
    ...overrides,
  };
}

function act(step: number, champion: ChampionId | null): DraftAction {
  const s = stepAt(step);
  return { step, drafter: s.drafter, type: s.type, champion };
}

/** Apply actions in order, failing the test on the first rejection. */
function play(board: Board, champions: ReadonlyArray<ChampionId | null>): Board {
  return champions.reduce<Board>((b, champ, i) => {
    const res = applyAction(b, act(i + 1, champ));
    if (!res.ok) throw new Error(`step ${i + 1} rejected: ${res.error.code}`);
    return res.board;
  }, board);
}

// 20 distinct champions in draft order: 6 bans, 6 picks, 4 bans, 4 picks.
const FULL_DRAFT: ChampionId[] = [
  "Azir", "Kalista", "Rumble", "Vi", "Corki", "Rell",
  "KSante", "Sejuani", "Orianna", "Varus", "Nautilus", "Gnar",
  "Ashe", "Renata", "Taliyah", "Jayce",
  "Ezreal", "Maokai", "Alistar", "Ahri",
];

describe("applyAction", () => {
  it("accepts a full legal 20-step draft", () => {
    const board = play(emptyBoard(), FULL_DRAFT);
    expect(board.actions).toHaveLength(20);
    expect(board.actions.map((a) => a.champion)).toEqual(FULL_DRAFT);
    expect(board.actions.map((a) => a.drafter)).toEqual(DRAFT_ORDER.map((s) => s.drafter));
  });

  it("does not mutate the input board", () => {
    const board = emptyBoard();
    const res = applyAction(board, act(1, "Azir"));
    expect(res.ok).toBe(true);
    expect(board.actions).toHaveLength(0);
  });

  it("rejects any action once the draft is complete", () => {
    const board = play(emptyBoard(), FULL_DRAFT);
    const res = applyAction(board, { step: 21, drafter: "first", type: "pick", champion: "Lux" });
    expect(res).toMatchObject({ ok: false, error: { code: "draft-complete" } });
  });

  it("rejects a champion already picked this game", () => {
    const board = play(emptyBoard(), FULL_DRAFT.slice(0, 7)); // KSante picked at step 7
    const res = applyAction(board, act(8, "KSante"));
    expect(res).toMatchObject({ ok: false, error: { code: "duplicate", champion: "KSante" } });
  });

  it("rejects picking a champion banned this game", () => {
    const board = play(emptyBoard(), FULL_DRAFT.slice(0, 6)); // Azir banned at step 1
    const res = applyAction(board, act(7, "Azir"));
    expect(res).toMatchObject({ ok: false, error: { code: "duplicate", champion: "Azir" } });
  });

  it("rejects banning a champion already banned this game", () => {
    const board = play(emptyBoard(), FULL_DRAFT.slice(0, 1));
    const res = applyAction(board, act(2, "Azir"));
    expect(res).toMatchObject({ ok: false, error: { code: "duplicate" } });
  });

  it("rejects the wrong drafter for a step", () => {
    // Step 1 belongs to the first drafter.
    const res = applyAction(emptyBoard(), { step: 1, drafter: "second", type: "ban", champion: "Azir" });
    expect(res).toMatchObject({ ok: false, error: { code: "wrong-drafter" } });

    // Step 9 (R2) belongs to the second drafter.
    const board = play(emptyBoard(), FULL_DRAFT.slice(0, 8));
    const res2 = applyAction(board, { step: 9, drafter: "first", type: "pick", champion: "Orianna" });
    expect(res2).toMatchObject({ ok: false, error: { code: "wrong-drafter" } });
  });

  it("rejects the wrong action type for a step", () => {
    const res = applyAction(emptyBoard(), { step: 1, drafter: "first", type: "pick", champion: "Azir" });
    expect(res).toMatchObject({ ok: false, error: { code: "wrong-type" } });
  });

  it("rejects an action for a step other than the next one", () => {
    const res = applyAction(emptyBoard(), act(2, "Azir"));
    expect(res).toMatchObject({ ok: false, error: { code: "wrong-step" } });
  });

  it("does not resume sequential entry while a later sketch step is occupied", () => {
    const later = setSketchAction(emptyBoard(), act(3, "Azir"));
    if (!later.ok) throw new Error(later.error.code);

    expect(applyAction(later.board, act(1, "Corki"))).toMatchObject({
      ok: false,
      error: { code: "later-actions" },
    });
  });

  it("allows a no-ban step and does not count it as a duplicate", () => {
    const board = play(emptyBoard(), [null, null, "Azir"]);
    expect(board.actions.map((a) => a.champion)).toEqual([null, null, "Azir"]);
  });

  it("accepts a full draft with no-bans in both ban phases", () => {
    const draft: Array<ChampionId | null> = [...FULL_DRAFT];
    draft[0] = null; // phase 1 ban
    draft[14] = null; // phase 2 ban
    const board = play(emptyBoard(), draft);
    expect(board.actions).toHaveLength(20);
  });

  it("rejects an empty pick", () => {
    const board = play(emptyBoard(), FULL_DRAFT.slice(0, 6));
    const res = applyAction(board, act(7, null));
    expect(res).toMatchObject({ ok: false, error: { code: "empty-pick" } });
  });

  describe("with Fearless lockouts", () => {
    // We draft first; Jinx locked for both teams, Lee Sin locked for us only.
    const locked = emptyBoard({
      ourDrafter: "first",
      lockedOut: { us: ["Jinx", "LeeSin"], them: ["Jinx"] },
    });
    const atFirstPick = play(locked, FULL_DRAFT.slice(0, 6));

    it("blocks a pick locked out for the picking team", () => {
      const res = applyAction(atFirstPick, act(7, "LeeSin")); // B1 = us
      expect(res).toMatchObject({ ok: false, error: { code: "locked-out", champion: "LeeSin" } });
    });

    it("allows the opponent to pick a champion locked only for us", () => {
      const afterB1 = play(locked, FULL_DRAFT.slice(0, 7));
      const res = applyAction(afterB1, act(8, "LeeSin")); // R1 = them
      expect(res.ok).toBe(true);
    });

    it("resolves us/them through ourDrafter", () => {
      const weAreSecond = play({ ...locked, ourDrafter: "second" }, FULL_DRAFT.slice(0, 6));
      const res = applyAction(weAreSecond, act(7, "LeeSin")); // B1 = them now
      expect(res.ok).toBe(true);
    });

    it("warns, but allows, banning a locked-out champion", () => {
      const res = applyAction(locked, act(1, "Jinx"));
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.warnings).toEqual([{ code: "ban-locked-out", champion: "Jinx" }]);
    });

    it("gives no warnings for an ordinary ban", () => {
      const res = applyAction(locked, act(1, "Azir"));
      expect(res.ok && res.warnings).toEqual([]);
    });
  });
});

describe("setSketchAction", () => {
  it("fills arbitrary valid steps and keeps actions sorted by step", () => {
    const atEight = setSketchAction(emptyBoard(), act(8, "Azir"));
    if (!atEight.ok) throw new Error(atEight.error.code);
    const atTwo = setSketchAction(atEight.board, act(2, "Corki"));

    expect(atTwo).toMatchObject({ ok: true, board: { actions: [{ step: 2 }, { step: 8 }] } });
  });

  it("replaces an action in the same step but rejects duplicate champions elsewhere", () => {
    const first = setSketchAction(emptyBoard(), act(8, "Azir"));
    if (!first.ok) throw new Error(first.error.code);
    const replacement = setSketchAction(first.board, act(8, "Orianna"));
    if (!replacement.ok) throw new Error(replacement.error.code);

    expect(replacement.board.actions).toEqual([act(8, "Orianna")]);
    expect(setSketchAction(replacement.board, act(9, "Orianna"))).toMatchObject({
      ok: false,
      error: { code: "duplicate", champion: "Orianna" },
    });
  });

  it("validates the draft slot's drafter and action type", () => {
    expect(setSketchAction(emptyBoard(), { ...act(8, "Azir"), drafter: "first" })).toMatchObject({
      ok: false,
      error: { code: "wrong-drafter" },
    });
    expect(setSketchAction(emptyBoard(), { ...act(8, "Azir"), type: "ban" })).toMatchObject({
      ok: false,
      error: { code: "wrong-type" },
    });
  });

  it("rejects empty picks but allows skipped bans at arbitrary ban steps", () => {
    expect(setSketchAction(emptyBoard(), act(1, null))).toMatchObject({ ok: true });
    expect(setSketchAction(emptyBoard(), act(7, null))).toMatchObject({
      ok: false,
      error: { code: "empty-pick" },
    });
  });

  it("enforces party-specific Fearless lockouts on picks", () => {
    const board = emptyBoard({ lockedOut: { us: ["Lux"], them: ["Gnar"] } });

    expect(setSketchAction(board, act(7, "Lux"))).toMatchObject({
      ok: false,
      error: { code: "locked-out", champion: "Lux" },
    });
    expect(setSketchAction(board, act(8, "Gnar"))).toMatchObject({
      ok: false,
      error: { code: "locked-out", champion: "Gnar" },
    });
  });

  it("preserves the ineffective-ban warning and removes a selected step", () => {
    const board = emptyBoard({ lockedOut: { us: ["Lux"], them: ["Lux"] } });
    const banned = setSketchAction(board, act(3, "Lux"));
    if (!banned.ok) throw new Error(banned.error.code);

    expect(banned.warnings).toEqual([{ code: "ban-locked-out", champion: "Lux" }]);
    expect(removeSketchAction(banned.board, 3).actions).toEqual([]);
    expect(removeSketchAction(board, 3)).toBe(board);
  });
});

describe("fearlessLockouts", () => {
  /** A finished game: `ours` and `theirs` are each team's 5 picks; bans are distinct fillers. */
  function game(gameNo: number, ourDrafter: Drafter, ours: ChampionId[], theirs: ChampionId[]): Board {
    const firstPicks = ourDrafter === "first" ? ours : theirs;
    const secondPicks = ourDrafter === "first" ? theirs : ours;
    const fp = [...firstPicks];
    const sp = [...secondPicks];
    let ban = 0;
    const actions: DraftAction[] = DRAFT_ORDER.map((s) => ({
      step: s.step,
      drafter: s.drafter,
      type: s.type,
      champion:
        s.type === "ban"
          ? `Ban${gameNo}_${ban++}`
          : (s.drafter === "first" ? fp : sp).shift()!, // 5 picks each, always defined
    }));
    return { id: `g${gameNo}`, ourSide: "blue", ourDrafter, actions, lockedOut: NO_LOCKOUTS };
  }

  // Four finished games of a Bo5; we are drafting game 5. Drafter alternates.
  const series: Board[] = [
    game(1, "first", ["Aatrox", "Viego", "Azir", "Zeri", "Rakan"], ["Gnar", "Sejuani", "Orianna", "Kaisa", "Nautilus"]),
    game(2, "second", ["Renekton", "Xin", "Taliyah", "Varus", "Rell"], ["Aatrox", "Maokai", "Corki", "Ezreal", "Alistar"]),
    game(3, "first", ["KSante", "Vi", "Ahri", "Jinx", "Lulu"], ["Jax", "Poppy", "Sylas", "Xayah", "Braum"]),
    game(4, "second", ["Rumble", "Wukong", "Syndra", "Ashe", "Leona"], ["Ornn", "Skarner", "Yone", "Lucian", "Milio"]),
  ];

  it("Off: nothing is locked", () => {
    expect(fearlessLockouts(series, "off")).toEqual({ us: [], them: [] });
  });

  it("no previous games: nothing is locked in any mode", () => {
    for (const mode of ["full", "soft", "off"] as const) {
      expect(fearlessLockouts([], mode)).toEqual({ us: [], them: [] });
    }
  });

  it("Full: every champion picked by either team is locked for both", () => {
    const { us, them } = fearlessLockouts(series, "full");
    // 4 games x 10 picks, minus Aatrox picked twice (games 1 and 2).
    expect(us).toHaveLength(39);
    expect(new Set(us)).toEqual(new Set(them));
    expect(us).toContain("Gnar"); // their pick, game 1
    expect(us).toContain("Leona"); // our pick, game 4
  });

  it("Soft: each team is locked only out of its own earlier picks", () => {
    const { us, them } = fearlessLockouts(series, "soft");
    expect(us).toHaveLength(20);
    expect(them).toHaveLength(20);
    expect(us).toContain("Zeri"); // ours, game 1 as first drafter
    expect(us).toContain("Varus"); // ours, game 2 as second drafter
    expect(us).not.toContain("Gnar"); // theirs: still open to us
    expect(them).toContain("Gnar");
    expect(them).not.toContain("Zeri");
  });

  it("Soft: a champion both teams have picked is locked for both", () => {
    const { us, them } = fearlessLockouts(series, "soft");
    expect(us).toContain("Aatrox");
    expect(them).toContain("Aatrox");
  });

  it("bans never create lockouts", () => {
    for (const mode of ["full", "soft"] as const) {
      const { us, them } = fearlessLockouts(series, mode);
      expect([...us, ...them].some((c) => c.startsWith("Ban"))).toBe(false);
    }
  });

  it("lockouts grow game by game through the series", () => {
    const sizes = [1, 2, 3, 4].map((n) => fearlessLockouts(series.slice(0, n), "full").us.length);
    expect(sizes).toEqual([10, 19, 29, 39]);
  });

  it("Full: game 5 board rejects a champion the opponent picked earlier", () => {
    const board = play(emptyBoard({ lockedOut: fearlessLockouts(series, "full") }), FULL_DRAFT.slice(0, 6));
    const res = applyAction(board, act(7, "Gnar"));
    expect(res).toMatchObject({ ok: false, error: { code: "locked-out" } });
  });

  it("Soft: game 5 board allows a champion only the opponent picked earlier", () => {
    const board = play(emptyBoard({ lockedOut: fearlessLockouts(series, "soft") }), FULL_DRAFT.slice(0, 6));
    expect(applyAction(board, act(7, "Gnar")).ok).toBe(true); // B1 = us
    expect(applyAction(board, act(7, "Zeri"))).toMatchObject({ ok: false, error: { code: "locked-out" } });
  });
});
