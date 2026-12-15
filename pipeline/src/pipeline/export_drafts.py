"""Extract every game's draft from the GRID feeds into a local Parquet table.

    uv run python -m pipeline.export_drafts

Writes data/derived/draft_actions.parquet (git-ignored). It holds per-game rows built
from licensed data, so it stays on this machine: never commit it or ship it in a bundle.
"""

from __future__ import annotations

import csv
import time
from dataclasses import asdict

import polars as pl

from pipeline.config import DERIVED_DIR, require_data_dir
from pipeline.draft import DraftRow, draft_rows


def dedupe_latest_session(rows: list[DraftRow]) -> list[DraftRow]:
    """A few feeds restart mid-series; keep each game's draft from its latest session."""
    latest: dict[tuple[str, int], DraftRow] = {}
    for row in rows:
        key = (row.game_id, row.sequence)
        if key not in latest or row.session > latest[key].session:
            latest[key] = row
    return sorted(latest.values(), key=lambda r: (r.series_id, r.game_id, r.sequence))


def main() -> None:
    data_dir = require_data_dir()
    with open(data_dir / "lol" / "series.csv", newline="", encoding="utf-8") as f:
        series = list(csv.DictReader(f))

    start = time.time()
    rows: list[DraftRow] = []
    for i, s in enumerate(series, start=1):
        rows.extend(dedupe_latest_session(draft_rows(data_dir / s["file"])))
        if i % 100 == 0:
            print(f"  {i}/{len(series)} series")

    DERIVED_DIR.mkdir(parents=True, exist_ok=True)
    out = DERIVED_DIR / "draft_actions.parquet"
    pl.DataFrame([asdict(r) for r in rows]).write_parquet(out)
    games = len({r.game_id for r in rows})
    print(f"Wrote {len(rows)} draft actions from {games} games to {out} in {time.time() - start:.0f}s")


if __name__ == "__main__":
    main()
