# DraftGraph: status

**Read this first in every session, and update it at the end of every session.**
Last updated: 2026-12-15. Deadline: **Jan 12, 2027, 11:00 am PT** (28 days).

## Decisions

| Decision | Choice | Date |
| --- | --- | --- |
| Product name | DraftGraph (repo stays `C9_Hackathon`) | Dec 14 |
| Default Fearless mode | Full | Dec 14 |
| Data scope | All leagues in the GRID set (LCK, LEC, LTA, LCS; 2025-2026) | Dec 14 |
| What ships | Aggregate stats only; per-game rows stay local (GRID license) | Dec 14 |
| Default stat window | Last 3 patches the team played; user can narrow or widen | Dec 14 |
| Out of scope v1 | Multiplayer, accounts, server DB, scrim log, in-app chat/LLM, post-series review (cut unless ahead) | Dec 14 |

## Done

- Design doc: https://claude.ai/artifact/3dMnZQ3S6uwN9sqLignrnw (summary in `docs/design.md`)
- Repo scaffold: web app (tldraw Lab + Planner placeholder), `packages/model`, `packages/engine`, `pipeline/`, agent skills, data-safety hook
- Engine: `DRAFT_ORDER`, `applyAction`, `fearlessLockouts`, `evaluateTrigger`, `matchBranch`, `undoLast`, `clearBoard`, tag merging/editing (74 tests). `Board.lockedOut` is `Lockouts { us, them }`; `Trigger.by` is `Party` (`us`/`them`)
- Pipeline: drafts with real steps, inferred roles, shared SQL (`pipeline/sql/`), stats bundles in `apps/web/public/bundles/` (6 leagues, 44 teams) with champion tags (contested, blind, late, flex); 30 tests
- Lab (T03): New board, draft-board shape, champion palette with stats and tags, tag manager (rename/hide/create/assign), all saved in the browser
- DataGrip: attach `pipeline/sql` and use `local_paths.sql` + `views.sql` + `explore.sql` (the old project scripts now point there)

## Not done yet (setup)

- [x] `pnpm fetch-docs` (tldraw docs for agents)
- [x] `cd pipeline`, `uv sync`, `uv run python -m pipeline.export_drafts`, then `uv run python -m pipeline.build_bundles`; commit the bundles
- [ ] Local `main` is still at the scaffold commit: fetch and check that T01-T03 are merged

## Task queue

Work top to bottom. Each task has a spec in `docs/tasks/`. One task per agent session.

| # | Task | Where | Status |
| --- | --- | --- | --- |
| T01 | Engine: `matchBranch` (which playbook branch is live) | WebStorm | done, PR `t01-match-branch` |
| T02 | Pipeline: team bundles (aggregates) + role inference | PyCharm | done, PR `t02-team-bundles` |
| T02b | Pipeline: ban-trade pairs, pair rates, game-number splits | PyCharm | todo (after T03) |
| T03a | Curated kit tags (dash, global, engage, poke...) for ~130 champions, human-reviewed | WebStorm | todo |
| T03 | Lab: shared store + DraftBoard shape + champion palette + tag manager | WebStorm | done, PR `t03-lab-board` |
| T04 | Lab: line arrows, comp and piece cards, team profile card | WebStorm | in progress: store, sketch mode and lines work (fixes listed in the spec); cards and readouts not started |
| T05 | Planner: series overview (Fearless budget, side/pick-order advisor) | WebStorm | todo |
| T06 | Planner: playbook editor (React Flow) + Promote from Lab | WebStorm | todo |
| T07 | Live draft mode | WebStorm | todo |
| T08 | Deploy, demo video, METHODOLOGY.md, workflow write-up | all | todo |

Schedule: T01-T03 by Dec 20 · T04 by Dec 27 · T05-T06 by Jan 3 · T07 by Jan 8 · T08 Jan 9-12.

## Data facts agents keep needing

Details live in `.agents/skills/grid-data` and `draft-rules`. The short version:

- 1,697 valid finished games. 2026 data is LEC and LCS only. Latest patch 16.17 has only 45 games.
- GRID drops skipped bans: use `step`, never `sequenceNumber`.
- First Selection is in the 2026 LEC/LCS data: the first drafter was on red side in 240 of 444 games.
- No role field anywhere: roles are inferred per game (`roles.py`); 95-100% consistent with each player's main role.
- Windows: team = last 3 patches it played (>= 10 games, median 18); league = last 3 patches (>= 60 games).
- LCS 16.11-16.17: blue side won 52 of 74 games.
- Trim names (`"Loki "`).

## Open questions

- Nothing in the app sets Fearless lockouts yet (every new board starts with none), so the locked-champion display can't be reached. Set them in the Lab, or wait for the T05 series plan?
- tldraw hobby key vs 100-day trial key for the deployed demo.
- Live mode in the demo video, or only the night-before prep story?

## Session protocol

**Start:** read this file, then the task spec. Agents also follow `AGENTS.md` automatically.
**End:** tick the task, add anything learned to "Data facts" or "Open questions", add a `BUILD_LOG.md` entry, commit.
