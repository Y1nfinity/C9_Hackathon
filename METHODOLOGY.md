# Methodology

How DraftGraph works, where its numbers come from, and how it was built. Written for the Cloud9 x JetBrains hackathon (Category 2).

## Problem

Fearless draft turned League of Legends drafting into a series-long resource problem. Coaches prepare scenario trees for each game and improvise late in series, where data is thinnest.

## Approach

DraftGraph is built around the night before a series and the draft itself: explore ideas loosely, turn the good ones into a plan, follow the plan on the day, then review it.

- **Lab (explore).** An infinite canvas (tldraw). Champion icons go anywhere and carry optional labels: us or them, pick, ban or maybe, a slot (B1-R5), a role, free notes. A box drawn around icons is a **container**: one draft experiment, which the engine reads and explains (problems, comp tags, Fearless conflicts, versions of the "maybes", match data). An arrow between containers means "continues from, if this happens" ("if they ban Orianna"). Position on the canvas never means anything, so a messy, Caedrel-style canvas still reads correctly.
- **Planner (commit).** A series: opponent, Bo1/3/5, Full or Soft Fearless. Each game's real draft is entered and checked by the engine, which carries Fearless into the next game. A champion budget per player and a side and pick-order comparison sit beside it.
- **Promote (the link).** Selecting a container and choosing Promote makes it the opening of a playbook for one game. The playbook points at the Lab rather than copying it: each arrow below the opening is a variation with its trigger, read like a chess opening book, with a main line the coach marks.
- **Live draft (follow).** A keyboard-only screen. As bans and picks are typed, it shows the current position in the playbook, what's planned next for us, what just broke and on which action, and when the draft has left the book. The plan is frozen when the draft starts, so a stray Lab edit can't change it mid-draft.
- **Draft-state counts (live and in the Lab).** Three numbers update with every action: how many of the league's 10 most-present champions are still open (for that game of the series in live mode), each enemy player's champions with 2+ games still available in their role, and how many picks the enemy still has after our last one. All three are counted from the draft order and the pools.
- **Scouting.** A report per team from its bundle: record by side and pick order, first-rotation picks, each player's most-played champions, bans by and against them with the league's rate beside each (marked at 1.5 times the league rate, from 3 or more bans), and pairs. Notes per team carry into the Planner.
- **Review.** After a series, each game's draft is checked against the plan it was played with (the copy frozen when live mode started), using the same rules as live mode: positions reached, the main line, each break and the action that caused it, and what happened to every planned move. The coach adds a grade and notes; the app computes no score of its own.
- **Sharing.** A series, its playbooks and the containers they read can be packed into a link (compressed into the URL fragment, so nothing is uploaded) or a file. It opens read-only; copying it in gives every record a new id.
- **No predictions.** No win probability, no suggested picks, no chat. Every number is shown with its sample size and patch window.

## Data

- Source: GRID series data provided for the hackathon (LCK, LEC, LTA, LCS; 2025-2026).
- Which games count: valid, finished game sessions only (`session_valid`, `finished`): 1,697 of 1,741.
- Drafts: each game's final full state lists its picks and bans. GRID drops skipped bans and renumbers the rest, so each action's real draft step is recovered by aligning the actions to the tournament draft order (13 games had skipped bans; 2 feeds recorded actions out of order and are placed per team). The first drafter is the team that makes the first pick, which under 2026 First Selection is not always blue side (first pick was on red in 239 of 1,697 games).
- Roles: the data has no role field, so roles are inferred per game. Jungle: most neutral-monster kills. Support: holds a support item. Mid: most early-game time on the map diagonal. Bot: shares the support's side lane in minutes 1-5. Top: the remaining player. Each player's main role is the role inferred most often. On a 73-game sample, per-game roles matched main roles 100% (jungle, support), 99% (mid) and 95% (top, bot).
- Windows: team stats use the last 3 patches the team played, widened to at least 10 games; league stats use each league's last 3 patches, widened to at least 60 games.
- Stats: presence, pick and ban rates (by side), win rates (overall and per pick slot B1-R5), first-rotation picks, player champion pools, bans by and against a team. Definitions: `.agents/skills/stat-evidence`.
- Champion tags (per league window): contested (picked or banned in half the games), blind (half its picks in the first three picks), late (three quarters of its picks in the last four), flex (two or more roles with a real share; top+bot needs more because role inference mixes those two about 5% of the time). Thresholds were set from the observed distributions.
- Small samples: every number carries its n; win rates also get a beta-binomial shrunk value toward 50% (weight of 10 games); n under 5 is flagged as low evidence.
- Shared SQL: the same view and stat queries (`pipeline/sql/`) run in DataGrip for exploration and in the Python pipeline for the bundles.
- Data handling: data stays on the local machine; only aggregate stats are shipped.

## How we built it

Each part of the repo had a home IDE, and agents worked one task at a time against written specs. The session-by-session record is `BUILD_LOG.md`.

| Tool | What it did |
| --- | --- |
| **DataGrip** | Explored the GRID files in DuckDB before any pipeline code. This is where the skipped-ban trap was found (GRID renumbers actions, so `sequenceNumber` isn't the draft step in 13 games). The view and stat SQL in `pipeline/sql/` is attached in DataGrip, so the same queries run there and in the pipeline. |
| **PyCharm** | The Python pipeline (uv, pytest, ruff): draft alignment, role inference, stats bundles. 34 tests on hand-counted synthetic data. |
| **WebStorm** | The web app and the draft engine (pnpm workspace, Vitest, Git). One branch and pull request per task. |
| **Junie** | Planned and built the first version of the freeform Lab in WebStorm (its plan is kept in `docs/archive/`). |
| **Claude agents** | Claude Code in the WebStorm project wrote the engine's draft rules test-first; later sessions ran Claude against the repo folder, one task spec per session. |

How the agents were kept on track:

- **A shared memory in the repo.** `docs/STATUS.md` (decisions, task queue, data facts), one spec per task in `docs/tasks/`, `AGENTS.md` (rules every agent follows), and skills in `.agents/skills/` (draft rules, stat evidence, GRID data handling, tldraw shapes).
- **Hard rules enforced by code.** A pre-commit hook and `pnpm check-data` refuse any licensed data; `pnpm test` also refuses file names that differ only by case.
- **An outside reviewer.** [redline](https://github.com/Kevin-Liu-01/redline), a linter for antipatterns common in AI-written code, reviewed the whole repo. It found the data check passing when it couldn't run, and a token scan that made the Lab 17 times slower on a large canvas. Its high-severity rules now run in CI (`docs/redline-review.md`).
- **Tests first for rules.** 183 engine tests (draft order, Fearless, First Selection, branch matching, playbooks, live mode, draft-state readouts, post-series review), 115 web tests, 34 pipeline tests.
- **Browser checks for everything a user touches.** Unit tests repeatedly passed while the product was broken: arrows that did nothing, a canvas crash when adding a piece, a followed plan shown as blocked. Each was caught by driving the built app in a browser or by testing the engine against the next task's needs.

## Limitations

- **Roles are inferred.** The data has no role field. Inference matches players' main roles 95-100% of the time; top and bot swap in about 5% of games.
- **Samples are small, and the app says so.** Team windows median 18 games. 2,035 of 2,182 player-champion pool entries have fewer than 5 games, so the champion budget ranks by games played, never by win rate. No team has 5+ games in all four side and pick-order combinations.
- **Coverage is uneven.** 2026 data covers LEC and LCS only; LCK and LTA windows come from 2025 patches.
- **Official games only.** No scrims or solo queue, which is where much of a team's real preparation shows.
- **Pairs and ban trades are listed only from a minimum sample** (5 games in a league, 3 for a team). A pair that isn't listed means "fewer than that", never zero.
- **Side and pick-order results swing by event and patch.** They are shown as history, not as advice.
- **Kit tags are curated by hand** from an AI-drafted list and are still being reviewed; data tags (contested, blind, late, flex) are computed.
- **No accounts or server.** Work is saved in the browser. Export makes a full backup; a share link sends a read-only copy of one series.
