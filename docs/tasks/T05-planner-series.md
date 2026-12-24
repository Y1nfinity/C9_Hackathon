# T05: Planner series overview

**Where:** WebStorm · **Agent:** Claude Agent or Junie, test-first for the engine parts · **Status:** built Dec 21 on `t05-planner-series`

## Goal
The Planner tab stops being a placeholder. A coach sets up a series (our team, the opponent, Bo1/Bo3/Bo5, Fearless mode), records each game's draft as it finishes, and sees two things: which champions each of our players still has left, and how the side and pick-order options compare for this game. This is the first screen of the "night before" demo after the Lab.

## Read first
- `docs/STATUS.md`, `docs/design.md`, the "What the Planner will need" section of `docs/tasks/T04-lab-cards.md`
- Skills: `draft-rules` (Fearless, First Selection), `stat-evidence`, `frontend-design`, `webapp-testing`, `build-log`
- Code: `packages/model/src/index.ts` (`SeriesPlan`, `SeriesGamePlan`, `Lockouts`), `packages/engine/src/draft.ts` (`fearlessLockouts`, `applyAction`), `apps/web/src/store/{draftStore,persistedState}.ts`, `apps/web/src/data/bundles.ts`, `apps/web/src/lab/evidence.ts` (bundle fields to `EvidenceRef`; reuse it, don't write a second one)

## Decisions this task makes
- **The series owns Fearless.** A container's own `lockedOut` stays a Lab sketch. When the Planner reads a container for game N, it adds the series lockouts for game N on top (engine function, below). It never writes them into the container.
- **A finished game is a `Board`.** Entered slot by slot with `applyAction`, so it is a legal draft. Lockouts for game N come from `fearlessLockouts(games 1..N-1, plan.fearless)`.
- **Our team comes first.** Default our team to Cloud9 Kia (`47351`) when it's in the index; any team can be chosen.

## Build
1. **Model.** Extend `SeriesGamePlan` with `result?: Board` (the finished draft) and `outcome?: "win" | "loss"`. Add `name?: string` to `SeriesPlan`. Keep `playbookId` (T06 uses it).
2. **Engine (tests first), `packages/engine/src/series.ts`:**
   - `seriesLockouts(plan, gameNumber): Lockouts`: the finished games before it, through `fearlessLockouts`. Unfinished earlier games are skipped and reported.
   - `withSeriesLocks(data: LabData, plan, gameNumber): LabData`: a copy where every container's `lockedOut` also holds the series lockouts. Pure; the store is untouched.
   - `gamesNeeded(format)`, and `seriesState(plan)`: score, next game number, whether the series is over.
   - Tests: Full vs Soft across 5 games with pick order changing between games (the us/them case), an unfinished game in the middle, a Bo3 that ends 2-0.
3. **Store.** `seriesPlans: Record<string, SeriesPlan>` plus `selectedSeriesId`, with create, update and delete. Store version 5; the migration keeps everything from version 4 unchanged. Also add **Export / Import JSON** for the whole persisted state (one file, versioned, validated through the same migration). This is the only backup a coach has, and it's how the demo data gets loaded.
4. **Series setup.** Pick our team and the opponent from the bundle index (grouped by league), format, Fearless mode (Full by default). Games 1..N as tabs.
5. **Game entry.** For each game: side and pick order (separate fields, never assume blue = first), then the 20 steps entered in order with the palette's champion search. Skip ban, undo, clear. Show the engine's message on an illegal move. Mark win or loss.
6. **Champion budget.** For each of our five players, their pool from the team bundle, in three tiers that update as games are recorded:
   - Tier 1: n >= 5 in the window. Tier 2: n 2-4. Tier 3: played once, or not played by this player but picked in the league for that role with presence >= 20%.
   - Rank inside a tier by games, then last patch played. **Not by win rate**: 2,035 of 2,182 pool entries have n < 5.
   - Fearless-locked champions move to a "used" row, saying which game used them and by which team.
   - The opponent's five players get the same view, collapsed by default.
7. **Side and pick-order advisor.** For the selected game, the four options (blue/red x first/second) side by side, each with:
   - our team's record there, and the opponent's, from `bySideAndPickOrder` (value, k/n, low evidence greyed);
   - the league's blue-side and first-pick results from the league bundle;
   - the league's presence for this game number from `byGame` (G1, G2, G3+), for the five champions most contested in that bucket.
   - No combined score, no "recommended" badge (AGENTS.md rule 5). A one-line warning that side results swing by event (stat-evidence rule 6).
   - Expect thin cells: no team has n >= 5 in all four combinations (Cloud9 Kia: 4, 8, 10 and 8 games). Empty means "no games", not 0%.

## Done when
- [ ] Engine tests above pass, written first
- [ ] Store migration test: a version-4 save opens with Lab data intact and no series
- [ ] Export, clear, import gives back the same state
- [ ] Entering game 1 locks its picks in game 2's budget under Full, and only the picking team's under Soft
- [ ] Every number in the budget and advisor shows n and the patch window
- [ ] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data` pass; browser check with a screenshot of a Bo3 after game 1
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## Out of scope
- Playbooks and Promote (T06), live mode (T07), post-series review.
- Changing the pipeline. If a stat is missing, show "not in the data" and note it in STATUS.

## As built

- **Engine:** `series.ts`: `seriesLockouts` (returns the locks plus `missing` and `partial` earlier games), `withSeriesLocks`, `seriesState`, `maxGames`, `gamesToWin`; 13 tests.
- **Store version 5:** `seriesPlans`, `playbooks`, `selectedSeriesId`. Game entry (`playGame`, `undoGame`, `clearGame`) checks every move with `applyAction` against the series locks for that game. Export/import (`persistedState.ts`, `planner/backup.ts`) writes one file with the store **and the Lab canvas** (tldraw's document): without the canvas, an import would leave records with no shapes and the next canvas sync would drop them.
- **UI** (`apps/web/src/planner/`): series list with Export and Import, setup row, game tabs with result and playbook marks, `GameEntry`, `Advisor`, `Budget`. Pure helpers in `readouts.ts` (8 tests). The Lab stays mounted while the Planner shows, so its canvas and undo survive a visit (`nav.ts`).
- **Advisor:** also lists what the opponent took in the first rotation for each pick order, and has a "choose" link per row that sets the game's side and pick order. The coach's choice is highlighted; nothing is recommended.
- **Not built:** the opponent's budget is a collapsed section, not a second full table.
