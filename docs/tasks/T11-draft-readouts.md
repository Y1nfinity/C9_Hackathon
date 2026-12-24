# T11: Draft-state readouts

**Where:** WebStorm · **Agent:** Claude Agent or Junie, engine test-first · **Status:** built Dec 24 · **Due:** Dec 31

## Goal
Three numbers that say how a draft is going, shown on every container's reading and in live mode: how many top-tier champions are still open, how many options each enemy player has left in their role, and how many counterpicks the enemy still has. They're the readouts from the design doc (the quach and Caedrel notes). Counts, not advice.

## Definitions (engine, `packages/engine/src/readouts.ts`, tests first)
- **Top tier still open:** of the league's 10 most-present champions in the current game-of-series bucket, those not banned, picked or Fearless-locked for us. Listed by name, with which of our remaining picks come before the enemy's next one.
- **Enemy options by role:** for each enemy player (when the container's opponent is set), champions from their pool with 2+ games still available to them. Shown as "Morgan, top: 3 left (Ornn, Renekton, K'Sante)".
- **Counterpicks left:** enemy picks still to come after our last filled pick, by phase ("they answer 2 more times in phase 2").
- All three take the facts they need as arguments (pools, presence ranking), so the engine stays free of data.

## Build
1. Engine functions and tests: empty board, mid phase 1, end of bans, Fearless locks, us drafting second.
2. Reading panel: a "Draft state" section at the top of a container's reading.
3. Live mode: the same three, compact, under "Position".
4. Every count names its source (league window, team window) on hover.

## Done when
- [x] Engine tests above; all existing tests pass
- [x] Browser check on the example canvas and in live mode
- [x] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Win probability or any score combining the three.

## As built

- **Engine:** `readouts.ts`, 8 tests. A `DraftSnapshot` (pick order, picks and bans with team, slot and role, Fearless locks) made from a board (`snapshotOfBoard`) or a container reading (`snapshotOfReading`), so the Lab and live mode share one definition. Unlabelled picks and bans fill the earliest free slot of their kind and team. `topTierOpen` (open, gone with why, our picks before their next), `enemyOptions` (pool champions with 2+ games still open; "picked" once they've filled that role), `counterpicksLeft` (their pick slots after our last pick, or after our first pick slot before we've picked, so a team picking second doesn't count the enemy's B1). Names match through the caller's key (`championKey`).
- **Facts:** `readouts/stateFacts.ts`, 2 tests. Top tier = the league's 10 most present champions; in live mode, for that game of the series (G1, G2, G3+). Pools from the opponent's team bundle. Live boards record no roles, so a pick's role is its usual one (50%+ of its league picks).
- **UI:** `readouts/DraftState.tsx`. "Draft state" opens a container's reading in the Lab (gone champions dimmed, with why on hover). In live mode it sits under the entry box rather than under Position: the entry column had the empty space, and there it never scrolls out of view at 1366x768. Every count says its source on hover.
- **Checked in a browser:** 9 checks (`readouts.py`) on the example canvas and a live game; the 57 earlier checks still pass.

