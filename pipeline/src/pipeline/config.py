"""Paths. The GRID data repo lives next to this repo, never inside it."""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = Path(
    os.environ.get("STL_DATA_DIR", REPO_ROOT.parent / "stl-hackathon-2026-grid-starter")
).resolve()

# Git-ignored working area for decompressed copies, DuckDB files and other extracts.
DERIVED_DIR = REPO_ROOT / "data" / "derived"

# Aggregate JSON bundles the web app loads. Aggregates only: no per-game rows.
BUNDLES_DIR = REPO_ROOT / "apps" / "web" / "public" / "bundles"


def require_data_dir() -> Path:
    if not (DATA_DIR / "lol" / "series.csv").exists():
        raise FileNotFoundError(
            f"GRID data not found at {DATA_DIR}. Clone stl-hackathon-2026-grid-starter "
            "next to this repo, or set STL_DATA_DIR."
        )
    return DATA_DIR
