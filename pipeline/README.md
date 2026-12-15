# Stats pipeline

Turns GRID series data into aggregate JSON bundles the web app loads. Runs on your machine only.

```bash
cd pipeline
uv sync
uv run pytest
```

The data is read from `../stl-hackathon-2026-grid-starter` (next to this repo), or from `STL_DATA_DIR`.

Steps (see `docs/design.md`): ingest → normalize → compute → shrink → export. Only `draft.py` exists so far.

Data rules: read `.agents/skills/grid-data/SKILL.md` before changing anything here.
