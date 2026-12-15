---
name: grid-data
description: Rules and facts for the licensed GRID hackathon data (stl-hackathon-2026-grid-starter). Use before writing, running or committing anything that reads the data, writes extracts, or ships stats to the web app.
---

# GRID data

The data repo's own `AGENTS.md` and `README.md` (in `../stl-hackathon-2026-grid-starter`) are the authority. Read them for the event format. This skill is the short version for this project.

## License rules (most important)

- **Never commit or publish the data or anything that contains it or allows rebuilding it**: `.zst`, decompressed `.jsonl`, copies of `meta/` or `series.csv`, Parquet or CSV extracts, DuckDB files, per-game or per-draft rows. This includes the deployed web app's `public/` folder.
- **Aggregate results are fine** to commit and ship: rates, counts, presence, n, charts.
- Read data from the local clone at `STL_DATA_DIR` (default `../stl-hackathon-2026-grid-starter`). Write intermediates to `data/derived/` (git-ignored).
- The license allows use only for building, demoing and judging the hackathon project, and only during the hackathon. No commercial use.
- A pre-commit hook (`scripts/check-no-data.mjs`) blocks the common file types. It can't catch a JSON file full of per-game rows, so check exports by hand.
- If data gets committed, stop and tell the user. Deleting it in a later commit isn't enough.

## What's in it (League of Legends)

- 745 series across LCK, LEC, LTA North and South, and LCS, 2025-2026. Index: `lol/series.csv` (series_id, event, stage, scheduled_start, teams, file).
- `meta/games.csv`: one row per game session with patch, sides, winner, `session_valid`. Count a result only if `session_valid` is true.
- `meta/characters.csv`, `players.csv`, `teams.csv`, `rosters.csv`, `tournaments.csv`.
- Feeds: `lol/events_{seriesId}_grid.jsonl.zst`, one envelope per line.

## Working with it

- Start from `series.csv` and `meta/`; open feeds only when you need drafts or in-game events.
- Stream feeds line by line (`zstandard.open(path, "rt")`). Never load a whole decompressed file.
- `seriesState` is partial unless `includesFullState` is true. Final results come from the last full state of each feed session; `sequenceNumber` restarts at each `grid-started-feed`.
- All ids are strings. Read id and patch columns as text: DuckDB and pandas otherwise turn patch `15.10` into `15.1`.
- Trim names: some player names carry stray spaces (`"Loki "`).
- `meta/rosters.csv` gives player -> champion -> side for every game (use it for champions), but its row order is not role order. Roles come from `game_players.parquet` (inferred, see `roles.py`).
- **Query through the shared views**, not raw files: `pipeline/sql/views.sql` defines `valid_games`, `team_games`, `drafts`, `player_games`, `player_roles` and more. Python loads them with `pipeline.db.connect()`; DataGrip runs the same file. Put each new stat in `pipeline/sql/stats/<name>.sql`.
- `uv run python -m pipeline.export_drafts` writes the git-ignored `data/derived/draft_actions.parquet` and `game_players.parquet`. Use the draft `step` column; see the draft-rules skill for why `sequenceNumber` isn't the step.
- Positions: both bases sit on the x = y diagonal, so mid is the diagonal. Which map edge is the top lane is not consistent across games, so find the bot lane through the support, never by fixed coordinates.
- Coverage: 1,741 game sessions, 1,697 valid and finished. 2025: LCK, LEC, LTA North, South and Cross-Conference. 2026: LEC and LCS only. Latest patch 16.17 (Aug-Oct 2026).
- Tests use small synthetic fixtures written in the test, never real data.
