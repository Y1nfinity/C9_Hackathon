# T11: Draft-state readouts

**Where:** WebStorm · **Agent:** Claude Agent or Junie, engine test-first · **Status:** todo · **Due:** Dec 31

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
- [ ] Engine tests above; all existing tests pass
- [ ] Browser check on the example canvas and in live mode
- [ ] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Win probability or any score combining the three.
