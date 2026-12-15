"""Tests use a small synthetic feed, never the licensed GRID data."""

import json
from pathlib import Path

import pytest
import zstandard

from pipeline.draft import (
    DRAFT_ORDER,
    DraftAlignmentError,
    DraftRow,
    assign_steps,
    draft_rows,
    final_full_states,
)
from pipeline.export_drafts import dedupe_latest_session


def _write_feed(path: Path, envelopes: list[dict]) -> None:
    text = "\n".join(json.dumps(e) for e in envelopes) + "\n"
    path.write_bytes(zstandard.ZstdCompressor().compress(text.encode("utf-8")))


def _state(actions: list[tuple[str, str, str]]) -> dict:
    return {
        "id": "s1",
        "games": [
            {
                "id": "g1",
                "draftActions": [
                    {
                        "sequenceNumber": i + 1,
                        "type": kind,
                        "drafter": {"id": team, "type": "team"},
                        "draftable": {"id": f"c{i}", "type": "character", "name": champ},
                    }
                    for i, (kind, team, champ) in enumerate(actions)
                ],
            }
        ],
    }


def test_reads_draft_from_final_full_state(tmp_path: Path) -> None:
    feed = tmp_path / "events_s1_grid.jsonl.zst"
    partial = {"events": [{"type": "team-banned-character", "includesFullState": False}]}
    early = {"events": [{"type": "x", "includesFullState": True, "seriesState": _state([("ban", "A", "Azir")])}]}
    final = {
        "events": [
            {
                "type": "series-ended-game",
                "includesFullState": True,
                "seriesState": _state([("ban", "A", "Azir"), ("ban", "B", "Orianna"), ("pick", "A", "Vi")]),
            }
        ]
    }
    _write_feed(feed, [{"events": [{"type": "grid-started-feed"}]}, partial, early, final])

    rows = draft_rows(feed)

    assert [(r.sequence, r.action, r.team_id, r.champion) for r in rows] == [
        (1, "ban", "A", "Azir"),
        (2, "ban", "B", "Orianna"),
        (3, "pick", "A", "Vi"),
    ]


def test_dedupe_keeps_latest_session() -> None:
    old = DraftRow("s1", "g1", 1, 1, "ban", "A", "Azir")
    new = DraftRow("s1", "g1", 2, 1, "ban", "A", "Orianna")
    other = DraftRow("s1", "g2", 1, 1, "ban", "B", "Vi")

    assert dedupe_latest_session([old, new, other]) == [new, other]


def test_splits_sessions_on_feed_restart(tmp_path: Path) -> None:
    feed = tmp_path / "events_s2_grid.jsonl.zst"
    s = {"events": [{"type": "x", "includesFullState": True, "seriesState": _state([("ban", "A", "Azir")])}]}
    restart = {"events": [{"type": "grid-started-feed"}]}
    _write_feed(feed, [restart, s, restart, s])

    assert len(final_full_states(feed)) == 2


# --- step alignment (GRID drops skipped bans and renumbers the rest) ---------------


def _game(pattern: list[tuple[str, str]]) -> list[DraftRow]:
    """pattern: (team, action) in GRID order; sequence numbers are gap-free like GRID's."""
    return [
        DraftRow("s1", "g1", 1, i + 1, action, team, f"C{i}")
        for i, (team, action) in enumerate(pattern)
    ]


def _full(first: str = "A", second: str = "B") -> list[tuple[str, str]]:
    team = {"first": first, "second": second}
    return [(team[d], a) for d, a in DRAFT_ORDER]


def test_full_draft_steps_match_sequence() -> None:
    rows = assign_steps(_game(_full()))
    assert [r.step for r in rows] == list(range(1, 21))
    assert rows[6].drafter == "first" and rows[7].drafter == "second"


def test_skipped_phase_two_bans_keep_real_steps() -> None:
    # Second drafter skips both phase-2 bans (steps 13 and 15): 18 actions remain.
    pattern = [p for i, p in enumerate(_full()) if i + 1 not in (13, 15)]
    rows = assign_steps(_game(pattern))
    assert len(rows) == 18
    assert [r.step for r in rows][12:] == [14, 16, 17, 18, 19, 20]
    assert rows[14].sequence == 15 and rows[14].step == 17  # GRID seq 15 is really step 17


def test_skipped_phase_one_ban() -> None:
    pattern = [p for i, p in enumerate(_full()) if i + 1 != 6]
    rows = assign_steps(_game(pattern))
    assert rows[5].action == "pick" and rows[5].step == 7


def test_first_drafter_comes_from_first_pick_not_first_action() -> None:
    # First drafter (team A) skips the opening ban, so team B acts first.
    pattern = [p for i, p in enumerate(_full()) if i + 1 != 1]
    rows = assign_steps(_game(pattern))
    assert rows[0].team_id == "B" and rows[0].drafter == "second" and rows[0].step == 2


def test_draft_without_picks_cannot_be_aligned() -> None:
    with pytest.raises(DraftAlignmentError):
        assign_steps(_game([("A", "ban")]))


def test_out_of_order_recording_falls_back_to_by_team() -> None:
    # R3 pick (step 12) recorded after the first phase-2 ban (step 13), as in one real feed.
    pattern = _full()
    pattern[11], pattern[12] = pattern[12], pattern[11]
    rows = assign_steps(_game(pattern))
    assert {r.alignment for r in rows} == {"by-team"}
    assert sorted(r.step for r in rows) == list(range(1, 21))
    r3 = next(r for r in rows if r.sequence == 13)
    assert r3.action == "pick" and r3.step == 12
