"""Extract draft actions from one GRID LoL series feed.

Each game's final full state has `draftActions`, with `sequenceNumber`,
`type` ("ban" | "pick"), `drafter.id` (team id) and `draftable.name` (champion).
Player -> champion comes from `teams[].players[].character` in the same state.

GRID leaves skipped bans out entirely and numbers the remaining actions 1..N with no
gaps, so `sequenceNumber` is NOT the draft step when a team skipped a ban. `assign_steps`
recovers the real step (1-20) by aligning the actions to the tournament draft order.
"""

from __future__ import annotations

import json
from collections.abc import Iterator, Sequence
from dataclasses import dataclass, replace
from pathlib import Path

import zstandard

# Tournament draft order: (drafter, action) for steps 1-20.
# Must match packages/engine/src/draftOrder.ts (the source of truth).
DRAFT_ORDER: tuple[tuple[str, str], ...] = (
    *(("first", "ban"), ("second", "ban")) * 3,
    ("first", "pick"),
    ("second", "pick"),
    ("second", "pick"),
    ("first", "pick"),
    ("first", "pick"),
    ("second", "pick"),
    ("second", "ban"),
    ("first", "ban"),
    ("second", "ban"),
    ("first", "ban"),
    ("second", "pick"),
    ("first", "pick"),
    ("first", "pick"),
    ("second", "pick"),
)


class DraftAlignmentError(ValueError):
    """The actions can't be placed on the draft order by skipping bans only."""


@dataclass(frozen=True)
class DraftRow:
    series_id: str
    game_id: str
    session: int
    sequence: int  # GRID's sequenceNumber: gap-free, so not the draft step
    action: str  # "ban" | "pick"
    team_id: str
    champion: str
    step: int | None = None  # real draft step 1-20; None if the draft can't be aligned
    drafter: str | None = None  # "first" | "second" (pick order, independent of side)
    alignment: str | None = None  # "exact" | "by-team" (see assign_steps); None if unaligned


def assign_steps(rows: Sequence[DraftRow]) -> list[DraftRow]:
    """Give one game's actions (in sequence order) their real draft step and drafter.

    The first drafter is the team that makes the first pick (picks are never skipped).

    "exact": walking the draft order, a step that doesn't match the next action is a
    skipped ban. When a team skipped one of two consecutive same-phase bans, which one it
    skipped can't be told apart; the earliest matching step is used.

    "by-team": a few feeds record actions slightly out of order across teams (each team's
    own actions stay in order). Then each team's k-th ban or pick goes to its k-th ban or
    pick slot in the draft order.
    """
    ordered = sorted(rows, key=lambda r: r.sequence)
    first_pick = next((r for r in ordered if r.action == "pick"), None)
    if first_pick is None:
        raise DraftAlignmentError("no picks in draft")
    first_team = first_pick.team_id
    try:
        return _align_exact(ordered, first_team)
    except DraftAlignmentError:
        return _align_by_team(ordered, first_team)


def _align_by_team(ordered: list[DraftRow], first_team: str) -> list[DraftRow]:
    slots: dict[tuple[str, str], list[int]] = {}
    for i, key in enumerate(DRAFT_ORDER, start=1):
        slots.setdefault(key, []).append(i)
    used: dict[tuple[str, str], int] = {}
    out: list[DraftRow] = []
    for row in ordered:
        drafter = "first" if row.team_id == first_team else "second"
        key = (drafter, row.action)
        k = used.get(key, 0)
        if k >= len(slots.get(key, [])):
            raise DraftAlignmentError(f"too many {row.action}s for the {drafter} drafter")
        used[key] = k + 1
        out.append(replace(row, step=slots[key][k], drafter=drafter, alignment="by-team"))
    return out


def _align_exact(ordered: list[DraftRow], first_team: str) -> list[DraftRow]:
    out: list[DraftRow] = []
    step = 0
    for row in ordered:
        drafter = "first" if row.team_id == first_team else "second"
        while step < len(DRAFT_ORDER) and DRAFT_ORDER[step] != (drafter, row.action):
            if DRAFT_ORDER[step][1] == "pick":
                raise DraftAlignmentError(f"pick step {step + 1} missing or out of order")
            step += 1  # a skipped ban
        if step >= len(DRAFT_ORDER):
            raise DraftAlignmentError("more actions than draft steps")
        out.append(replace(row, step=step + 1, drafter=drafter, alignment="exact"))
        step += 1
    return out


def _envelopes(path: Path) -> Iterator[dict]:
    with zstandard.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


def final_full_states(path: Path) -> list[dict]:
    """Last full seriesState of each feed session (a session restarts at grid-started-feed)."""
    finals: list[dict] = []
    current: dict | None = None
    for env in _envelopes(path):
        for event in env.get("events", []):
            if event.get("type") == "grid-started-feed" and current is not None:
                finals.append(current)
                current = None
            if event.get("includesFullState") and event.get("seriesState"):
                current = event["seriesState"]
    if current is not None:
        finals.append(current)
    return finals


def draft_rows(path: Path) -> list[DraftRow]:
    rows: list[DraftRow] = []
    for session, state in enumerate(final_full_states(path), start=1):
        series_id = str(state.get("id", ""))
        for game in state.get("games", []):
            game_rows = [
                DraftRow(
                    series_id=series_id,
                    game_id=str(game.get("id", "")),
                    session=session,
                    sequence=int(action["sequenceNumber"]),
                    action=action["type"],
                    team_id=str(action["drafter"]["id"]),
                    champion=action["draftable"]["name"].strip(),
                )
                for action in game.get("draftActions", [])
            ]
            if not game_rows:
                continue
            try:
                rows.extend(assign_steps(game_rows))
            except DraftAlignmentError:
                rows.extend(game_rows)  # kept, with step and drafter left empty
    return sorted(rows, key=lambda r: (r.session, r.game_id, r.sequence))
