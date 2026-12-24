# T12: Post-series review

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** todo · **Due:** Jan 4

## Goal
After a series, see each game's draft against its playbook: which line held, where it broke and on which action, the coach's own grade of the draft, and notes to carry into the next meeting with that team. The design doc's fourth Planner view, cut from v1 and now in reach because live mode records everything it needs.

## Build
1. **Model:** `SeriesGamePlan.review?: { grade?: number; notes?: string }` (grade = the coach's share of the draft, 0-100, e.g. 55 for "55/45"). Store version bump with a migration test.
2. **Engine (tests first):** `reviewGame(branches, result)`: the deepest position reached, the main-line positions reached and missed, each break with its action (from `whatBroke`), and the planned moves that happened, were blocked, or never came up. Uses the live copy when the game was drafted live, else the playbook's current branches (and says which).
3. **Review screen** (a "Review" tab on a finished series): per game, the draft strip, the playbook tree with the path taken highlighted, breaks listed with their actions, grade slider, notes. A series summary: grades by game, how many games stayed on the main line.
4. **Carry forward:** "Add to scouting notes" copies a game's notes to the opponent's scouting note (T10).

## Done when
- [ ] Engine tests: on-plan game, a break in phase 1, off plan from the start, no playbook
- [ ] Browser check on the example series after finishing game 3
- [ ] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Game results beyond win or loss (gold, objectives): not in the bundles.
