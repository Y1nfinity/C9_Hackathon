# T07: Live draft mode

**Where:** WebStorm · **Agent:** Claude Agent or Junie, engine test-first · **Status:** built Dec 21 on `t07-live-draft` (from `t05-planner-series`) · **Due:** Jan 8

## Goal
One screen for draft day. The coach types bans and picks as they happen; the screen shows where the draft sits in tonight's playbook, what just broke, and what Fearless has left. Readable at a glance, driven by keyboard. In the demo this is game 2 of the Cloud9 series, following the playbook promoted in T06.

## Read first
- `docs/STATUS.md`; `docs/tasks/T05-planner-series.md` and `T06-planner-playbook.md`, both "As built"
- Skills: `draft-rules`, `stat-evidence`, `frontend-design`, `webapp-testing`, `build-log`
- Engine: `branch.ts` (`matchBranch`), `playbook.ts` (`branchesOf`), `series.ts` (`seriesLockouts`, `withSeriesLocks`)
- Web: `store/draftStore.ts` (`playGame`, `undoGame`, `clearGame` already enter a game's draft through the engine with the series locks), `planner/{SeriesView,GameEntry,PlaybookEditor,playbookData,readouts}.ts*`, `nav.ts`

## What already exists (don't rebuild it)
- Entering a game's draft, legal moves only, with Fearless from earlier games: `playGame` and friends. Live mode is a second screen over the **same** `SeriesGamePlan.result`, not a second copy of the draft.
- Branches for a game: `branchesOf(withSeriesLocks(lab, plan, n), playbook)`.
- Which branches are live, pending, broken or blocked: `matchBranch(branches, board)`.
- Our players' remaining pools: `budgetFor` and `usedInSeries`.

## Build

### 1. Engine fix first (tests first): a planned move that happened isn't "blocked"
Today `matchBranch` flags a branch as blocked as soon as its planned champion appears on the board, **including when we made exactly the planned move**. Checked Dec 21: plan "we ban Azir at step 1", board "we ban Azir at step 1" gives `blockedResponse: [root]`. Live mode would show the plan we are following as broken.

- A planned token is **done** when the board has the same champion by the same team as the same action (`maybe` counts as done by a pick). The step doesn't have to match: the coach may take it a slot early.
- It's **blocked** when the champion was used any other way (by the other team, or banned instead of picked), or it's a pick Fearless locks for that team.
- Add `done: Map<branchId, PlannedToken[]>` to `BranchMatch`, or a separate `planProgress(branch, board)`. Keep every existing test; add: followed exactly, taken a slot early, taken by them, banned instead of picked, a `maybe` settled by a pick.

### 2. Engine (tests first), `packages/engine/src/live.ts`
- `livePlan(branches, board)`: `matchBranch` plus, for the current branch, **what's planned for us next**: the cumulative plan (the branch's response plus its ancestors'), minus what's done, ours only, sorted by step; tokens with no step come after, as "any time".
- `whatBroke(branches, board)`: for each broken branch, the step whose action broke it (replay the board one action at a time; the first prefix where it turns broken). Used to show "Broken at R1: they picked Orianna".
- `offPlan`: true when every branch below the root is broken. Pending children still count as on plan.
- `closestPositions(branches, board, count = 2)`: when off plan, the positions whose cumulative plan shares the most picks and bans with the board (same champion, team and action). Ties: shallower first. Shown, never applied.
- Tests: a 3-branch playbook (the T06 example tree is fine as a fixture) followed through a full draft; a trigger breaking mid-draft; off plan; closest positions; us drafting second.

### 3. Store
- `SeriesGamePlan.live?: { branches: Branch[]; playbookId: string; frozenAt: string }`. `startLive(seriesId, n)` freezes `branchesOf(...)` with the series locks for that game, so a stray Lab edit mid-draft changes nothing. `refreshLive` re-reads it on request; `endLive` drops the copy. Store version 6, with a migration test.

### 4. Live screen (`planner/LiveDraft.tsx`), opened from the game with "Start live draft"
- **Entry.** One text field that always has focus. Type to filter champions (prefix, then contains, then initials: "tf" gives Twisted Fate); `Enter` applies the top match; `Tab` cycles matches. With the field empty: `Space` = no ban (ban steps only), `Backspace` = undo. Illegal moves show the engine's message and change nothing. Everything goes through `playGame` / `undoGame`.
- **Board strip.** The 20 slots, one row per phase, tinted by map side, the next slot outlined gold (reuse the `GameEntry` board styles).
- **Where we are.** The current position's name and note; "Next for us" from `livePlan` (e.g. "B2: Lulu or Ezreal (maybe)"); pending variations with their triggers in words (`triggerText`); "Just broke" from `whatBroke`, shown for the next 3 actions then folded into a "Broken (n)" list; blocked responses with the reason.
- **Off plan.** A clear banner, the two closest positions as links that open them in the playbook tree, and nothing else.
- **Fearless strip.** Each of our five players' tier 1 and tier 2 champions still open, updating as champions are taken (in this game, or locked by earlier ones).
- **Finish.** At step 20: "We won" / "We lost", then back to the series; the next game's locks and budget already follow from the result.
- No win probability, no suggested pick beyond what the coach planned (AGENTS.md rule 5).

## Done when
- [ ] Step 1 fix and step 2 engine tests pass, written first; all existing engine tests still pass
- [ ] A full 20-step draft by keyboard only, with one skipped ban, an illegal attempt and an undo
- [ ] With the T06 example playbook: the current position moves as triggers happen, a broken variation says which action broke it, off plan shows when it should, and a followed plan is never shown as blocked
- [ ] Editing the Lab mid-draft doesn't change the live screen until "Refresh plan"
- [ ] Game 2 starts with game 1's locks
- [ ] Usable at 1366x768 with no scrolling for the main view
- [ ] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data` pass; browser screenshot mid-draft
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## Cut first if late
1. Anomaly flags (a role held later than this opponent usually holds it): they need a per-team "pick timing by role" stat the pipeline doesn't produce. Not in this task.
2. `closestPositions`; keep the plain off-plan banner.
3. Tab cycling; keep Enter on the top match.

## Out of scope
- Reading the draft from a broadcast or the game client. Suggested picks. Post-series review.

## As built

- **Engine fix:** `tokenState` and `planProgress` in `branch.ts`: done (same team, same move, any slot; a pick settles a maybe), blocked (used another way, or a pick Fearless locks), or open. `matchBranch` uses it, so a followed plan is no longer "blocked". One existing test planned "they pick Azir" and expected it blocked after they picked Azir; under the corrected rule that's done, so the test now plans the pick for us (taken by them), keeping its point about speculative boards.
- **`live.ts`:** `livePlan` (current positions, path, next for us, blocked, off plan), `whatBroke`, `closestPositions`. "Next for us" also drops moves whose slot has passed, and slotless ones once we have no moves of that kind left. 10 tests, on the T06 example tree.
- **Store version 6:** `SeriesGamePlan.live` holds the frozen branches and the container names at the time. `startLive` freezes or refreshes; `endLive` drops it.
- **UI:** `planner/LiveDraft.tsx`, opened with "Start live draft" on a game (needs side and pick order; works without a playbook, as entry plus Fearless). Champion matching in `liveText.ts` (prefix, word start, initials, then anywhere; unavailable last), 6 tests.
- **Checked in a browser at 1366x768:** 15 checks: focus, a full draft by keyboard with an illegal attempt, an undo and a skipped ban, the variation following Orianna at B1, "just broke" naming the action, no page scroll, game 2 locks, score.
- **Not built:** anomaly flags (cut as planned: no per-team pick-timing stat).
