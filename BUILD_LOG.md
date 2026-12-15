# Build log

One entry per agent session, newest first. Format: `.agents/skills/build-log/SKILL.md`.

### 2026-12-14: T01 matchBranch (test-first)

- **Agent:** Claude (claude.ai over the desktop bridge), on branch `t01-match-branch`
- **Asked for:** plan and implement T01: which playbook branches are live, pending or broken as a draft unfolds
- **Did:** `packages/engine/src/branch.ts` (`evaluateTrigger`, `matchBranch`) and 27 tests; `Trigger.by` changed from first/second drafter to us/them in `packages/model`
- **Checks:** tests run red first (module missing), then 58/58 engine tests green; typecheck clean for model, engine, web; web build passes
- **Needed fixing by hand:** nothing; 3 tests first failed on bad test data (Azir banned in setup, then picked), which the engine rightly rejected
- **Note:** triggers say "us/them" because under First Selection our pick order can change between games of a series, and a playbook written for game 2 shouldn't break when we end up drafting second

### 2026-12-14: Draft step alignment, data findings, status and task system

- **Agent:** Claude (claude.ai, working on the repo and DataGrip project over the desktop bridge)
- **Asked for:** fix three problems found while exploring the data in DataGrip, then set up a way to keep working across sessions
- **Did:** `draft.py` now assigns the real draft step and first/second drafter (GRID drops skipped bans and renumbers; 2 feeds record actions out of order); trimmed names; skills updated (role order, stat window, data coverage); added `docs/STATUS.md` and `docs/tasks/` T01-T03
- **Checks:** 9 pipeline tests pass; alignment checked on all 1,737 games (1,734 exact, 2 by-team, 1 invalid game with no picks)
- **Needed fixing by hand:** nothing
- **Note:** exploring in DataGrip first caught a data trap (sequence number is not the draft step in 13 games) before any stat was built on it

### 2026-12-14: Engine applyAction and fearlessLockouts (test-first)

- **Agent:** Claude Agent (Claude Code, WebStorm project)
- **Asked for:** vitest tests first, then `applyAction(board, action)` and `fearlessLockouts(previousGames, mode)`
- **Did:** `packages/engine/src/draft.test.ts` (26 tests) and `draft.ts`; changed `Board.lockedOut` in `packages/model` from a flat list to `Lockouts { us, them }`
- **Checks:** tests written and run red first (module missing), then 31/31 engine tests green; `pnpm typecheck` clean for model, engine, web
- **Needed fixing by hand:** nothing; one test typing error caught by typecheck (vitest doesn't typecheck), fixed by the agent
- **Note:** Soft Fearless is per team, so a flat lockout list on the board couldn't express it. Lockouts are keyed us/them, not first/second, because pick order can change between games under First Selection. applyAction returns a result object (error code + warnings) rather than throwing, so the board UI can show why a move is illegal

### 2026-12-14: Repo scaffold

- **Agent:** Claude (claude.ai, before moving into JetBrains)
- **Asked for:** a starting repo matching the design doc's stack and layout
- **Did:** pnpm monorepo (web app with tldraw, model and engine packages), Python pipeline with a draft extractor, agent instructions and skills, data-safety pre-commit hook
- **Checks:** typecheck, 5 engine tests, 2 pipeline tests, production build all passing; draft extractor checked against one real GRID file locally
- **Needed fixing by hand:** nothing yet
- **Note:** found that the GRID license forbids shipping per-game rows, so the hosted demo can only carry aggregate stats; built that into the skills and the hook
