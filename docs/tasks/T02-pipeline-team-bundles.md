# T02: Pipeline team bundles and role inference

**Where:** PyCharm (explore in DataGrip first) · **Agent:** Junie or Claude Agent · **Status:** todo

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
