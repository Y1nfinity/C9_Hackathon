# DraftGraph: status

**Read this first in every session, and update it at the end of every session.**
Last updated: 2026-12-14 (evening). Deadline: **Jan 12, 2027, 11:00 am PT** (29 days).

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
- Engine: `DRAFT_ORDER`, `applyAction`, `fearlessLockouts`, `evaluateTrigger`, `matchBranch` (58 tests). `Board.lockedOut` is `Lockouts { us, them }`; `Trigger.by` is `Party` (`us`/`them`)
- Pipeline: `draft.py` extracts drafts with real steps (handles skipped bans and out-of-order feeds); `export_drafts` writes local `data/derived/draft_actions.parquet` (9 tests)
- DataGrip project `DataGripProjects/DraftGraph data`: views over GRID data + `drafts` view, 7 starter queries

## Not done yet (setup)

- [ ] `pnpm fetch-docs` (tldraw docs for agents)
- [ ] Re-run `uv run python -m pipeline.export_drafts`, then re-run the `drafts` view in `01_setup_views.sql` (adds `step`, `drafter`, `alignment`)

## Task queue

Work top to bottom. Each task has a spec in `docs/tasks/`. One task per agent session.

| # | Task | Where | Status |
| --- | --- | --- | --- |
| T01 | Engine: `matchBranch` (which playbook branch is live) | WebStorm | done, PR `t01-match-branch` |
| T02 | Pipeline: team bundles (aggregates) + role inference | PyCharm | todo |
| T03 | Lab: shared store + DraftBoard shape + champion palette | WebStorm | todo |
| T04 | Lab: line arrows, comp and piece cards, team profile card | WebStorm | todo |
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
- `meta/rosters.csv` row order is not role order; roles must be inferred.
- Trim names (`"Loki "`).

## Open questions

- Feed player order = role order? Check across files before relying on it (T02).
- tldraw hobby key vs 100-day trial key for the deployed demo.
- Live mode in the demo video, or only the night-before prep story?

## Session protocol

**Start:** read this file, then the task spec. Agents also follow `AGENTS.md` automatically.
**End:** tick the task, add anything learned to "Data facts" or "Open questions", add a `BUILD_LOG.md` entry, commit.
