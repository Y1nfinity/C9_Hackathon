# DraftGraph: status

**Read this first in every session, and update it at the end of every session.**
Last updated: 2026-12-26. Deadline: **Jan 12, 2027, 11:00 am PT** (17 days).

## Decisions

| Decision | Choice | Date |
| --- | --- | --- |
| Product name | DraftGraph (repo stays `C9_Hackathon`) | Dec 14 |
| Default Fearless mode | Full | Dec 14 |
| Data scope | All leagues in the GRID set (LCK, LEC, LTA, LCS; 2025-2026) | Dec 14 |
| What ships | Aggregate stats only; per-game rows stay local (GRID license) | Dec 14 |
| Default stat window | Last 3 patches the team played; user can narrow or widen | Dec 14 |
| Lab model | Freeform: labelled champion tokens, and containers that each read as one draft experiment. Position means nothing; no nesting; Fearless locks sit on the container | Dec 15 |
| Planner model | Reads Lab experiments like a chess opening book (positions, variations, main line) and holds series-wide Fearless | Dec 15 |
| Playbooks | Point at Lab containers and read their arrows live; nothing copied. `Branch.response` is us/them token labels. Live mode will freeze a copy | Dec 21 (confirmed by Alex) |
| Out of scope v1 | Multiplayer, accounts, server DB, scrim log, in-app chat/LLM, post-series review (cut unless ahead) | Dec 14 |

## Done

- Design doc: https://claude.ai/artifact/3dMnZQ3S6uwN9sqLignrnw (summary in `docs/design.md`)
- Repo scaffold: web app (tldraw Lab + Planner placeholder), `packages/model`, `packages/engine`, `pipeline/`, agent skills, data-safety hook
- Engine: `DRAFT_ORDER`, `applyAction`, `fearlessLockouts`, `evaluateTrigger`, `matchBranch`, `undoLast`, `clearBoard`, tag merging/editing (74 tests). `Board.lockedOut` is `Lockouts { us, them }`; `Trigger.by` is `Party` (`us`/`them`)
- Pipeline: drafts with real steps, inferred roles, shared SQL (`pipeline/sql/`), stats bundles in `apps/web/public/bundles/` (6 leagues, 44 teams) with champion tags (contested, blind, late, flex), splits by game of the series, champion pairs and ban pairs (T02b); 34 tests
- Engine, Lab side: `readContainer` (what an experiment says, with problems), `versionsOf`, `compareReadings`, `draftKey`, `toBoard`/`fromBoard` (127 engine tests in all)
- Lab (T04, all 7 steps): champion icons with labels, containers, yellow pen, arrows that continue a draft when a trigger happens. Each container is read in the side panel: problems, comp, versions, Fearless "already picked", match data, opponent habits. Compare 2-4 side by side, save pieces, open as a draft board, example canvas. Palette with stats and tags, and a tag manager (T03). All saved in the browser
- Planner (T05, T06): series setup, game-by-game draft entry through the engine, series Fearless (`seriesLockouts`, `withSeriesLocks`), champion budget, side and pick-order advisor, JSON export/import of Lab and Planner together; Promote from the Lab, React Flow playbook tree with main line and live trigger editing, three templates (`branchesOf`, `promotable`, `transpositions`). 155 engine and 81 web tests
- Live draft (T07): keyboard screen over the game's draft, frozen copy of the playbook, where-we-are readout (`livePlan`, `whatBroke`, `closestPositions`), Fearless strip. 171 engine tests
- Ship prep (T08): first-run example (Cloud9 vs Team Liquid, 1-1, game 3 playbook), `vercel.json`, METHODOLOGY and README filled, Devpost text, video script and workflow story drafted in `docs/submission/`
- redline review (Dec 24, `t09-redline`): 270 findings triaged, all 6 high fixed; data check fails closed and the hook is executable; Lab reads 17x faster on a heavy canvas; Planner loads on demand. Details in `docs/redline-review.md`; CI runs redline
- Kit tags (T04 step 1): core tags on icons, minor ones in tooltips and filters, opinion tags marked; `pnpm import-tags` rebuilds them
- DataGrip: attach `pipeline/sql` and use `local_paths.sql` + `views.sql` + `explore.sql` (the old project scripts now point there)

## Not done yet (setup)

- [x] `pnpm fetch-docs` (tldraw docs for agents)
- [x] `cd pipeline`, `uv sync`, `uv run python -m pipeline.export_drafts`, then `uv run python -m pipeline.build_bundles`; commit the bundles
- [x] T04 work committed on `t04-lab-cards` (Dec 21); typecheck, 127 engine + 65 web + 34 pipeline tests, build and `check-data` pass. Local `main` fast-forwarded to GitHub `main`
- [x] Push `t04-lab-cards`
- [x] PRs #3 and #4 merged into `main` (Dec 21)
- [x] `t05-planner-series` branched from `main`
- [ ] Run `pnpm install` on `t05-planner-series`: it adds `@xyflow/react`
- [ ] Push `t05-planner-series` and open its PR (T05 + T06). `t07-live-draft` branches from it: open T07's PR against `main` after #5 merges, or against `t05-planner-series` before
- [ ] Alex: try the Lab with real icons; review the T03a kit tags

## Task queue

Work top to bottom. Each task has a spec in `docs/tasks/`. One task per agent session.

| # | Task | Where | Status |
| --- | --- | --- | --- |
| T01 | Engine: `matchBranch` (which playbook branch is live) | WebStorm | done, PR `t01-match-branch` |
| T02 | Pipeline: team bundles (aggregates) + role inference | PyCharm | done, PR `t02-team-bundles` |
| T02b | Pipeline: game-number splits first (G1, G2, G3+; pick and ban rates), then league-level ban pairs and champion pairs with n >= 5. Too thin per team: 4 of 44 teams have any pair at n >= 5 | PyCharm | done Dec 15, on `t04-lab-cards` |
| T03a | Kit tags: 29 tags on 173 champions, from `data/champion_tags.json` | WebStorm | automated audit fixes applied Dec 26; **Alex's human review pending**, list in the spec |
| T03 | Lab: shared store + DraftBoard shape + champion palette + tag manager | WebStorm | done, PR `t03-lab-board` |
| T04 | Freeform Lab: tokens, containers, readings, branching, pieces, evidence (7 steps, one session each) | WebStorm | built Dec 15, all 7 steps; needs Alex's try-out and a PR |
| T05 | Planner: series setup, game entry, Fearless budget, side/pick-order advisor, JSON export/import | WebStorm | built Dec 21 on `t05-planner-series`; needs Alex's try-out and a PR |
| T06 | Planner: Promote containers to a playbook, React Flow tree, templates | WebStorm | built Dec 21 on `t05-planner-series` (same PR as T05) |
| T07 | Live draft mode: engine fix for followed plans, `live.ts`, frozen plan, keyboard screen | WebStorm | built Dec 21 on `t07-live-draft`; needs Alex's try-out and a PR |
| T08 | Deploy, first-run example, demo video, write-ups, submit | all | prepared Dec 21 on `t08-ship` (example, deploy config, write-up drafts); deployed Dec 26 at https://draftgraph.vercel.app (tldraw hobby key, valid to 2027-12-27); video and submission left for Alex |
| T10 | Opponent scouting report: one page per team, into the Lab, notes | WebStorm | built Dec 24 on `t10-scouting`; needs Alex's try-out and a PR |
| T11 | Draft-state readouts: top tier open, enemy options by role, counterpicks left | WebStorm | built Dec 24 on `t11-readouts`; needs Alex's try-out and a PR |
| T12 | Post-series review: draft against playbook, grade, notes carried forward | WebStorm | built Dec 24 on `t12-review`; needs Alex's try-out and a PR |
| T13 | Sharing a series read-only, and polish of the hero flow | WebStorm | built Dec 24 on `t13-polish` with a design pass (`docs/design.md`); needs Alex's try-out and a PR |
| T17 | Safer local saving (save state, failed-write handling, backup reminder, keep-data request) and quieter controls | WebStorm | built Dec 26, on `main` Dec 27 |
| T21 | Draft by side: a broadcast-style view (blue left, red right; bans on top, picks as cards) beside the 20-step strip, for the Planner's draft and the live draft, with an In order / By side toggle kept per browser | WebStorm | built Dec 29, labels by map side when shown by side; on `main` Dec 29 |
| T20 | Usability round from the review doc: plainer names (board, game plan, Use for a game), Use for a game on the container, New container button, advisor as rows, folded reading sections, two tags per tile, ? help menu, slot pencil, shorter hints; dark theme (System/Light/Dark); a game page as four steps; detail by zoom | WebStorm | built Dec 29 on `t20-usability`; needs Alex's try-out and the user test |
| T19 | Live improvising: pressure champions (live and in Lab readings), what-if preview, change any entered step, sketch from here | WebStorm | built Dec 26, pressure made compact (icons and one short tag) Dec 27, on `main` Dec 27 |
| T18 | Plans: several Lab canvases (switch, new, rename, duplicate, delete), the worked example as a plan with its series, a tutorial plan, an empty-plan card | WebStorm | built Dec 26, on `main` Dec 27 |

Schedule: T10 by Dec 28 · T11 by Dec 31 · T12 by Jan 4 · T13 by Jan 8 · ship Jan 9-11 (submit Jan 11). Cut from the end: T13, then T12.

## Data facts agents keep needing

Details live in `.agents/skills/grid-data` and `draft-rules`. The short version:

- 1,697 valid finished games. 2026 data is LEC and LCS only. Latest patch 16.17 has only 45 games.
- GRID drops skipped bans: use `step`, never `sequenceNumber`.
- First Selection is in the 2026 LEC/LCS data: the first drafter was on red side in 240 of 444 games.
- No role field anywhere: roles are inferred per game (`roles.py`); 95-100% consistent with each player's main role.
- Windows: team = last 3 patches it played (>= 10 games, median 18); league = last 3 patches (>= 60 games).
- LCS 16.11-16.17: blue side won 52 of 74 games.
- Trim names (`"Loki "`).
- tldraw is 4.5.12, but `pnpm fetch-docs` downloads docs for the latest release (5.7): check APIs against `node_modules`.
- Champion budget: in 16.15-16.17 only Blaber (Vi, 5 games) has a champion at 5+ games on Cloud9 Kia; tier 2 (2-4 games) is where the pools are.
- Pair stats: a bundle lists a pair from 5 games up (league) or 3 (team). Not listed means "fewer", not zero.

## Open questions

- **JetBrains use is the thinnest part of the story.** Judges score how thoroughly JetBrains tools were used, and most sessions in `BUILD_LOG.md` ran Claude outside the IDE. Before Jan 9, consider doing the remaining work (T03a review fixes, polish) with Junie or Air inside WebStorm, committing `.junie`, and recording a short clip of it for the video.
- **T03a CC immunity:** agree whether short unstoppable windows and displacement-only immunity qualify; Zaahen's brief R immunity was left untagged pending that rule.
- tldraw: stay on 4.5.12 for the hackathon, or upgrade to 5.x? The T04 spec assumes we stay.
- Live mode in the demo video, or only the night-before prep story?

## Session protocol

**Start:** read this file, then the task spec. Agents also follow `AGENTS.md` automatically.
**End:** tick the task, add anything learned to "Data facts" or "Open questions", add a `BUILD_LOG.md` entry, commit.
