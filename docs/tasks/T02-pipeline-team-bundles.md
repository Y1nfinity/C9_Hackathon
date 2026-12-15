# T02: Pipeline team bundles and role inference

**Where:** PyCharm (explore in DataGrip first) · **Agent:** Junie or Claude Agent · **Status:** done (Dec 14)

## Goal
Aggregate-only JSON bundles the web app loads: one for the league view and one per team. This is the evidence behind every number in the Lab and Planner.

## Read first
- Skills: `grid-data`, `stat-evidence`, `draft-rules`
- Code: `pipeline/src/pipeline/draft.py`, `export_drafts.py`, `config.py`
- DataGrip: `02_explore.sql` queries 3-6 show the shapes of the data

## Build
0. **Shared SQL (links Python and DataGrip).** Move the view definitions from the DataGrip project's `01_setup_views.sql` into `pipeline/sql/views.sql`, with file paths taken from DuckDB variables instead of hard-coded:
   `SET VARIABLE data_dir = '...'` and `SET VARIABLE derived_dir = '...'`, then `read_csv(getvariable('data_dir') || '/meta/games.csv', ...)`.
   Python (`pipeline/src/pipeline/db.py`) opens DuckDB, sets both variables from `config.py`, and runs `views.sql`. DataGrip attaches the `pipeline/sql` folder and runs a two-line `local_paths.sql` (git-ignored) that sets the variables, then `views.sql`. Each stat's SQL lives in `pipeline/sql/stats/<name>.sql`, so the same query runs in DataGrip and in the pipeline. Tested: DuckDB 2.0 accepts `getvariable()` in `read_csv` paths inside views.
1. **Roles.** Check whether feed `teams[].players[]` order is role order across 20+ files. If yes, extract it. If not, infer each player's role from their most-played champions' usual role (pooled across the league), and write the method into `METHODOLOGY.md`.
2. **Stats** (keys from the stat-evidence skill), all with n and patch window, valid finished games only, default window = last 3 patches:
   - League: presence, pick and ban rate (by side), win rate by pick slot (B1-R5), ban-trade pairs, pair rate.
   - Team: roster by role, player pools (games, last played, win rate, shrunk win rate), first-rotation picks, bans by side, side and pick-order choices under First Selection.
3. **Export** to `apps/web/public/bundles/league.json` and `apps/web/public/bundles/teams/<team_id>.json`, plus `index.json` (teams, windows, build date). A test asserts no bundle contains game ids or per-game rows.
4. CLI: `uv run python -m pipeline.build_bundles [--window 16.15-16.17]`.

## Done when
- [ ] Hand-counted synthetic tests for each stat; shrinkage test
- [ ] "No per-game data" test passes on real output
- [ ] Spot-check 3 numbers against DataGrip queries
- [ ] `uv run pytest` passes; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Game-number-in-series splits (later, if n allows). Scrims.

## As built

- **Roles** (`roles.py`, `players.py`): the data has no role field (feed `roles` always empty, player order shuffles), so roles are inferred per game: jungle = most neutral-monster kills; support = support item (else fewest minions); mid = most early time on the x = y diagonal; bot = shares the support's side lane in minutes 1-5; top = the other. Checked on 73 games: jungle and support 100%, mid 99%, top and bot 95% agreement with each player's main role. Window tuning: minutes 1-5 beat 1.5-12 (95% vs 84%) because supports roam later.
- **Exports** (`export_drafts`): `draft_actions.parquet` and `game_players.parquet` in `data/derived/`.
- **Shared SQL** (`pipeline/sql/`): `views.sql` (paths from `data_dir` / `derived_dir` variables), `stats/*.sql` (one query per stat), `explore.sql` (DataGrip), `local_paths.example.sql`.
- **Windows:** team = last 3 patches it played, widened to at least 10 games; league = last 3 patches of that league, widened to at least 60 games.
- **Bundles** (`build_bundles`): `apps/web/public/bundles/index.json`, `leagues/<slug>.json`, `teams/<team_id>.json`. 6 leagues, 44 teams, about 2 MB, about 20 s. A guard fails the build on game or series ids.
- **Tests:** 25 (roles, bundles on a hand-counted dataset, drafts). Spot-checked against direct queries: LCS blue wins 52/74, Cassiopeia presence 61/74, Thanatos Rumble 3/5.
- **Champion tags** (added Dec 14): `contested`, `blind`, `late`, `flex` per league window, plus each champion's role split and early/late pick shares. Rules in `TAG_RULES`; flex checked on sampled games (Corki, Poppy, Pantheon, Jayce, Galio, Aurora, Ziggs; Ashe top/bot noise excluded by the top+bot rule).
- **Deferred to T02b:** ban-trade pairs, champion pair rates, splits by game number in a series.
