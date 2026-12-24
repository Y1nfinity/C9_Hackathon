# T12: Post-series review

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** built Dec 24 · **Due:** Jan 4

## Goal
After a series, see each game's draft against its playbook: which line held, where it broke and on which action, the coach's own grade of the draft, and notes to carry into the next meeting with that team. The design doc's fourth Planner view, cut from v1 and now in reach because live mode records everything it needs.

## Build
1. **Model:** `SeriesGamePlan.review?: { grade?: number; notes?: string }` (grade = the coach's share of the draft, 0-100, e.g. 55 for "55/45"). Store version bump with a migration test.
2. **Engine (tests first):** `reviewGame(branches, result)`: the deepest position reached, the main-line positions reached and missed, each break with its action (from `whatBroke`), and the planned moves that happened, were blocked, or never came up. Uses the live copy when the game was drafted live, else the playbook's current branches (and says which).
3. **Review screen** (a "Review" tab on a finished series): per game, the draft strip, the playbook tree with the path taken highlighted, breaks listed with their actions, grade slider, notes. A series summary: grades by game, how many games stayed on the main line.
4. **Carry forward:** "Add to scouting notes" copies a game's notes to the opponent's scouting note (T10).

## Done when
- [x] Engine tests: on-plan game, a break in phase 1, off plan from the start, no playbook
- [x] Browser check on the example series after finishing game 3
- [x] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Game results beyond win or loss (gold, objectives): not in the bundles.

## As built

- **Model and store:** `SeriesGamePlan.review` (`grade` 0-100, `notes`) and `SeriesGamePlan.played`. Store version 8; reviews are checked on the way in (a grade outside 0-100 is dropped) and a save without reviews comes back as the same object. `setReview` merges and clamps; blanking both removes the review.
- **Kept the plan a game was played against:** T07's "Done" threw the frozen copy away, so a review would have judged the draft against the playbook as edited afterwards. `endLive` now keeps it as `played` when the draft is complete; the review reads `live ?? played`, and falls back to the current playbook only for games never drafted live (and says so on the card).
- **Engine:** `review.ts`, `reviewGame(branches, result, mainLine)`, 4 tests (on plan, a break in phase 1, off plan from the start, no playbook). Uses `matchBranch`, `whatBroke` and `tokenState`, so it agrees with live mode. Breaks are listed only where the parent held: a child of a broken variation didn't break on its own.
- **Review tab:** appears beside the game tabs once any game has a draft. A summary (games that stayed on the main line, grades by game, a table per game), then one card per game: the draft strip, the playbook as an indented tree (reached, broke with the action, not reached, main line, "ended here"), where it broke, planned moves grouped happened / blocked / never came up, a grade slider (shown as 55/45; dimmed until set), notes, and "Add to scouting notes", which appends "Game 3: ..." to the opponent's note.
- **The tree is not the React Flow editor:** the review is read-only and has to be read at a glance, so it's an indented list. The editor stays one click away.
- **Example data:** the example playbook's main line now runs opening, then "Orianna first" (set in `scripts/make_example.py` too), so the review has a main line to hold or break.
- **Checked in a browser:** 15 checks (`review.py`): play game 3 of the example live with their Orianna ban, review shows 2-1, the break at R ban 1, the main line 1 of 2, grade 55/45, notes carried into scouting, all kept after a reload. The 66 earlier checks still pass.

