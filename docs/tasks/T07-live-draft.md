# T07: Live draft mode

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** todo (after T06)

## Goal
One screen for draft day. The coach types bans and picks as they happen; the screen shows where the draft sits in tonight's playbook, what just broke, and what Fearless has left. Readable at a glance, driven by keyboard.

## Read first
- `docs/STATUS.md`; `docs/tasks/T05-planner-series.md`, `T06-planner-playbook.md`
- Skills: `draft-rules`, `stat-evidence`, `frontend-design`, `webapp-testing`, `build-log`
- Code: `packages/engine/src/{draft,branch,series,playbook}.ts`, the Planner's game entry from T05

## Build
1. **Start.** From a series game: confirm side and pick order, then "Start live draft". This freezes a copy of the playbook's derived branches (T06), so a stray Lab edit mid-draft changes nothing. The copy is kept with the game.
2. **Entry.** Type a champion name (fuzzy match, Enter to apply), `Space` or `0` for a skipped ban, `Backspace` to undo. Each action goes through `applyAction`; illegal ones show the engine's message and nothing changes. Fearless lockouts come from `seriesLockouts`.
3. **Where we are.** After each action run `matchBranch`:
   - the current branch (deepest live), with its planned response for our next steps;
   - pending branches still reachable from here, each with its trigger;
   - just broken: what broke and by which action, shown for a few steps then folded away;
   - blocked responses: the planned champion was taken or is locked;
   - **off plan** when nothing below the root is live: show the two prepared positions closest to the board (most shared picks and bans) and leave it there.
4. **Fearless.** A strip with each of our players' tier-1 and tier-2 champions left (T05 budget), updating as champions go.
5. **Finish.** At step 20, mark win or loss; the draft is saved as the game's `result`, so the next game's lockouts and budget update.

## Done when
- [ ] A full 20-step draft by keyboard only, with one skipped ban, an illegal attempt and an undo
- [ ] With a 3-branch playbook: the current branch moves as triggers happen, a broken branch is reported, off plan shows when it should
- [ ] Game 2 starts with game 1's lockouts
- [ ] Usable at 1366x768 with no scrolling for the main view
- [ ] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data` pass; screenshot mid-draft
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## Cut first if late
- Anomaly flags (a role held later than this opponent usually holds it): need a "pick timing by role" stat per team that the pipeline doesn't produce yet.
- The "closest prepared positions" list; keep the plain "off plan" state.

## Out of scope
- Reading the draft from a broadcast or the client. Suggested picks. Post-series review.
