"""Extract every game's draft and players from the GRID feeds into local Parquet tables.

    uv run python -m pipeline.export_drafts

Writes, to data/derived/ (git-ignored):
- draft_actions.parquet: every pick and ban with its real draft step
- game_players.parquet:  every player in every game with champion and inferred role

Both hold per-game rows built from licensed data, so they stay on this machine: never
commit them or ship them in a bundle.
"""

from __future__ import annotations

import csv
import time
from dataclasses import asdict

import polars as pl

from pipeline.config import DERIVED_DIR, require_data_dir
from pipeline.draft import DraftRow, draft_rows
from pipeline.players import PlayerGameRow, player_game_rows


def dedupe_latest_session(rows: list[DraftRow]) -> list[DraftRow]:
    """A few feeds restart mid-series; keep each game's draft from its latest session."""
    latest: dict[tuple[str, int], DraftRow] = {}
    for row in rows:
        key = (row.game_id, row.sequence)
        if key not in latest or row.session > latest[key].session:
            latest[key] = row
    return sorted(latest.values(), key=lambda r: (r.series_id, r.game_id, r.sequence))


def dedupe_players_latest_session(rows: list[PlayerGameRow]) -> list[PlayerGameRow]:
    latest: dict[tuple[str, str], PlayerGameRow] = {}
    for row in rows:
        key = (row.game_id, row.player_id)
        if key not in latest or row.session > latest[key].session:
            latest[key] = row
    return sorted(latest.values(), key=lambda r: (r.series_id, r.game_id, r.team_id, r.player_id))


def main() -> None:
    data_dir = require_data_dir()
    with open(data_dir / "lol" / "series.csv", newline="", encoding="utf-8") as f:
        series = list(csv.DictReader(f))

    start = time.time()
    drafts: list[DraftRow] = []
    players: list[PlayerGameRow] = []
    for i, s in enumerate(series, start=1):
        path = data_dir / s["file"]
        drafts.extend(dedupe_latest_session(draft_rows(path)))
        players.extend(dedupe_players_latest_session(player_game_rows(path)))
        if i % 100 == 0:
            print(f"  {i}/{len(series)} series")

    DERIVED_DIR.mkdir(parents=True, exist_ok=True)
    pl.DataFrame([asdict(r) for r in drafts]).write_parquet(DERIVED_DIR / "draft_actions.parquet")
    pl.DataFrame([asdict(r) for r in players]).write_parquet(DERIVED_DIR / "game_players.parquet")
    print(
        f"Wrote {len(drafts)} draft actions and {len(players)} player rows "
        f"from {len({r.game_id for r in drafts})} games to {DERIVED_DIR} in {time.time() - start:.0f}s"
    )


if __name__ == "__main__":
    main()
