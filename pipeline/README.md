# Stats pipeline

Turns GRID series data into aggregate JSON bundles the web app loads. Runs on your machine only.

```bash
cd pipeline
uv sync
uv run pytest                                # 25 tests, synthetic data only
uv run python -m pipeline.export_drafts      # ~3-5 min: data/derived/*.parquet (local, never committed)
uv run python -m pipeline.build_bundles      # ~20 s:   apps/web/public/bundles/*.json (aggregates, committed)
uv run ruff check src tests && uv run ruff format src tests
```

The GRID data is read from `../stl-hackathon-2026-grid-starter` (next to this repo), or from `STL_DATA_DIR`.

| Module | Does |
| --- | --- |
| `draft.py` | Picks and bans per game, with the real draft step |
| `roles.py`, `players.py` | Players per game, champion, inferred role |
| `export_drafts.py` | Writes both to `data/derived/` |
| `db.py` | DuckDB with the shared views from `sql/views.sql` |
| `build_bundles.py` | Windows, stats (`sql/stats/*.sql`), JSON bundles, no-per-game guard |

**DataGrip:** attach the `pipeline/sql` folder, copy `local_paths.example.sql` to `local_paths.sql` (git-ignored), run it, then `views.sql`, then anything in `explore.sql` or `stats/`.

Data rules: read `.agents/skills/grid-data/SKILL.md` before changing anything here.
