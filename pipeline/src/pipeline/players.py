"""Per-game player rows (player, champion, inferred role) from one GRID LoL series feed.

One pass over the feed collects, per game, the early-game positions of each player
(from event actor states) and the final full state (box score with kills and items).
Rows are per game, built from licensed data: they stay in data/derived/, never shipped.
"""

from __future__ import annotations

import json
from collections import defaultdict
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import zstandard

from pipeline.roles import (
    EARLY_FROM_MIN,
    EARLY_TO_MIN,
    SUPPORT_ITEMS,
    PlayerSignals,
    assign_roles,
)


@dataclass(frozen=True)
class PlayerGameRow:
    series_id: str
    game_id: str
    session: int
    team_id: str
    side: str
    player_id: str
    player_name: str
    champion: str
    role: str | None
    role_method: str
    minion_kills: int
    monster_kills: int
    early_samples: int


def _ts(s: str) -> datetime:
    return datetime.fromisoformat(s)


def _envelopes(path: Path) -> Iterator[dict]:
    with zstandard.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


def _unit_kills(player: dict, unit: str) -> int:
    return sum(int(k.get("count", 0)) for k in player.get("unitKills") or [] if k.get("unitName") == unit)


def _items(player: dict) -> set[str]:
    inv = player.get("inventory") or {}
    return {i.get("name", "") for i in inv.get("items", [])} if isinstance(inv, dict) else set()


def player_game_rows(path: Path) -> list[PlayerGameRow]:
    rows: list[PlayerGameRow] = []
    session = 0
    final_state: dict | None = None
    current_game: str | None = None
    clock_start: dict[str, datetime] = {}
    early: dict[tuple[str, str], list[tuple[float, float]]] = defaultdict(list)

    def flush() -> None:
        if final_state is not None:
            rows.extend(_rows_from_state(final_state, session, early))

    for env in _envelopes(path):
        occurred = env.get("occurredAt")
        for event in env.get("events", []):
            etype = event.get("type")
            if etype == "grid-started-feed":
                flush()
                session += 1
                final_state, current_game = None, None
                clock_start.clear()
                early.clear()
            if event.get("includesFullState") and event.get("seriesState"):
                final_state = event["seriesState"]
            if etype == "series-started-game":
                current_game = str((event.get("target") or {}).get("id", "")) or None
            elif etype == "game-started-gameClock" and current_game and occurred:
                clock_start.setdefault(current_game, _ts(occurred))
            actor = event.get("actor") or {}
            if actor.get("type") == "player" and current_game in clock_start and occurred:
                minutes = (_ts(occurred) - clock_start[current_game]).total_seconds() / 60
                pos = ((actor.get("state") or {}).get("game") or {}).get("position")
                if pos and EARLY_FROM_MIN <= minutes <= EARLY_TO_MIN:
                    early[(current_game, str(actor.get("id")))].append((pos["x"], pos["y"]))
    if session == 0:
        session = 1
    flush()
    return rows


def _rows_from_state(
    state: dict, session: int, early: dict[tuple[str, str], list[tuple[float, float]]]
) -> list[PlayerGameRow]:
    rows: list[PlayerGameRow] = []
    series_id = str(state.get("id", ""))
    for game in state.get("games", []):
        if not game.get("draftActions"):
            continue
        game_id = str(game.get("id", ""))
        for team in game.get("teams", []):
            players = team.get("players") or []
            signals = []
            for p in players:
                s = PlayerSignals(
                    player_id=str(p["id"]),
                    minion_kills=_unit_kills(p, "minion"),
                    monster_kills=_unit_kills(p, "neutralMinion"),
                    has_support_item=bool(_items(p) & SUPPORT_ITEMS),
                )
                s.add_positions(early.get((game_id, s.player_id), []))
                signals.append(s)
            roles = assign_roles(signals)
            for p, s in zip(players, signals, strict=True):
                assignment = roles.get(s.player_id)
                rows.append(
                    PlayerGameRow(
                        series_id=series_id,
                        game_id=game_id,
                        session=session,
                        team_id=str(team.get("id", "")),
                        side=str(team.get("side", "")),
                        player_id=s.player_id,
                        player_name=str(p.get("name", "")).strip(),
                        champion=str((p.get("character") or {}).get("name", "")).strip(),
                        role=assignment.role if assignment else None,
                        role_method=assignment.method if assignment else "none",
                        minion_kills=s.minion_kills,
                        monster_kills=s.monster_kills,
                        early_samples=sum(s.lane_counts.values()),
                    )
                )
    return rows
