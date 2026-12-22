"""Stats bundles on a small hand-built dataset (no GRID data). Every expected number is hand-counted."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import polars as pl
import pytest

from pipeline.build_bundles import Window, assert_aggregate_only, build, champion_tags, choose_window, win_rate
from pipeline.db import connect
from pipeline.draft import DRAFT_ORDER

A, B = "101", "202"
G1 = "11111111-1111-1111-1111-111111111111"
G2 = "22222222-2222-2222-2222-222222222222"
G3 = "33333333-3333-3333-3333-333333333333"
G4 = "44444444-4444-4444-4444-444444444444"  # invalid session: must be ignored

# game: (patch, started_at, blue team, first drafter, winner, valid)
GAMES = {
    G1: ("16.9", "2026-05-02T18:00:00Z", A, A, A, True),
    G2: ("16.10", "2026-05-16T18:00:00Z", B, A, B, True),  # A drafts first from red side
    G3: ("16.10", "2026-05-17T18:00:00Z", A, B, A, True),  # B drafts first from red side
    G4: ("16.10", "2026-05-18T18:00:00Z", A, A, B, False),
}
ROLES = ("top", "jungle", "mid", "bot", "support")


def _write_csv(path: Path, header: list[str], rows: list[list[object]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


def _champions(game: str) -> list[str]:
    """20 distinct champions in draft order, with Azir placed per game."""
    champs = [f"Champ{game[0]}{i:02d}" for i in range(20)]
    if game in (G1, G2):
        champs[6] = "Azir"  # step 7 = B1, the first drafter (A) picks Azir
    if game == G3:
        champs[0] = "Azir"  # step 1, the first drafter (B) bans Azir
    return champs


@pytest.fixture(scope="module")
def dataset(tmp_path_factory: pytest.TempPathFactory) -> tuple[Path, Path]:
    root = tmp_path_factory.mktemp("grid")
    data, derived = root / "data", root / "derived"

    _write_csv(
        data / "lol" / "series.csv",
        ["series_id", "event", "stage", "scheduled_start", "teams", "file"],
        [
            [f"s{i}", "LCS - Split 2", "Regular", GAMES[g][1], "A vs B", f"lol/events_s{i}.jsonl.zst"]
            for i, g in enumerate(GAMES)
        ],
    )
    game_rows, roster_rows, drafts, players = [], [], [], []
    for i, (g, (patch, started, blue, first, winner, valid)) in enumerate(GAMES.items()):
        game_rows.append(
            [
                "lol",
                f"s{i}",
                g,
                1,
                "Summoner's Rift",
                patch,
                started,
                "true",
                winner,
                A,
                "Team A",
                "blue" if blue == A else "red",
                0,
                B,
                "Team B",
                "blue" if blue == B else "red",
                0,
                1,
                str(valid).lower(),
            ]
        )
        second = B if first == A else A
        for step, ((drafter, action), champ) in enumerate(zip(DRAFT_ORDER, _champions(g), strict=True), start=1):
            team = first if drafter == "first" else second
            drafts.append(
                {
                    "series_id": f"s{i}",
                    "game_id": g,
                    "session": 1,
                    "sequence": step,
                    "action": action,
                    "team_id": team,
                    "champion": champ,
                    "step": step,
                    "drafter": drafter,
                    "alignment": "exact",
                }
            )
        for team, name in ((A, "Team A"), (B, "Team B")):
            picks = [
                c
                for (d, a), c in zip(DRAFT_ORDER, _champions(g), strict=True)
                if a == "pick" and (first if d == "first" else second) == team
            ]
            # The first drafter's B1 pick (Azir in G1/G2) goes to its mid player.
            order = [picks[1], picks[2], picks[0], picks[3], picks[4]]
            for role, champ in zip(ROLES, order, strict=True):
                pid = f"{team}-{role}"
                roster_rows.append(
                    [
                        "lol",
                        f"s{i}",
                        g,
                        1,
                        team,
                        name,
                        "blue" if team == blue else "red",
                        pid,
                        f"{name} {role}",
                        "",
                        champ,
                        "active",
                        1,
                    ]
                )
                players.append(
                    {
                        "series_id": f"s{i}",
                        "game_id": g,
                        "session": 1,
                        "team_id": team,
                        "side": "blue" if team == blue else "red",
                        "player_id": pid,
                        "player_name": f"{name} {role}",
                        "champion": champ,
                        "role": role,
                        "role_method": "signals",
                        "minion_kills": 0,
                        "monster_kills": 0,
                        "early_samples": 0,
                    }
                )
    _write_csv(
        data / "meta" / "games.csv",
        [
            "title",
            "series_id",
            "game_id",
            "game_number",
            "map",
            "patch",
            "started_at",
            "finished",
            "winner_team_id",
            "team1_id",
            "team1_name",
            "team1_side",
            "team1_score",
            "team2_id",
            "team2_name",
            "team2_side",
            "team2_score",
            "session",
            "session_valid",
        ],
        game_rows,
    )
    _write_csv(
        data / "meta" / "rosters.csv",
        [
            "title",
            "series_id",
            "game_id",
            "game_number",
            "team_id",
            "team_name",
            "side",
            "player_id",
            "player_name",
            "character_id",
            "character_name",
            "participation_status",
            "session",
        ],
        roster_rows,
    )
    _write_csv(
        data / "meta" / "teams.csv",
        ["title", "team_id", "name", "other_names", "series_count", "events", "first_seen", "last_seen"],
        [["lol", A, "Team A", "", 4, "LCS", "", ""], ["lol", B, "Team B", "", 4, "LCS", "", ""]],
    )
    _write_csv(
        data / "meta" / "players.csv",
        [
            "title",
            "player_id",
            "name",
            "other_names",
            "latest_team_id",
            "latest_team_name",
            "team_ids",
            "series_count",
            "first_seen",
            "last_seen",
        ],
        [["lol", "x", "x", "", A, "Team A", A, 1, "", ""]],
    )
    derived.mkdir(parents=True)
    pl.DataFrame(drafts).write_parquet(derived / "draft_actions.parquet")
    pl.DataFrame(players).write_parquet(derived / "game_players.parquet")
    return data, derived


@pytest.fixture(scope="module")
def bundles(dataset: tuple[Path, Path], tmp_path_factory: pytest.TempPathFactory) -> Path:
    out = tmp_path_factory.mktemp("bundles")
    build(connect(*dataset), out, min_patches=3, min_team_games=1, min_league_games=1)
    return out


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


# ---- windows and evidence -------------------------------------------------------------------


def test_window_takes_min_patches_then_widens_to_min_games() -> None:
    patches = [("16.10", 4), ("16.9", 3), ("16.8", 20), ("16.7", 30)]
    assert choose_window(patches, min_patches=2, min_games=5) == Window(("16.10", "16.9"), 7)
    assert choose_window(patches, min_patches=2, min_games=10) == Window(("16.10", "16.9", "16.8"), 27)
    assert choose_window(patches, min_patches=9, min_games=0).games == 57
    assert Window(("16.10", "16.9"), 7).label == "16.9-16.10"


def test_win_rate_shrinks_toward_half() -> None:
    wr = win_rate(3, 4)
    assert wr["value"] == 0.75 and wr["n"] == 4 and wr["lowEvidence"] is True
    assert wr["shrunk"] == round((3 + 5) / (4 + 10), 4)


# ---- champion tags --------------------------------------------------------------------------


def tags(**kw) -> list[str]:
    base = {"games": 100, "games_present": 10, "picks": 10, "early_picks": 0, "late_picks": 0, "role_picks": {}}
    return champion_tags(**{**base, **kw})


def test_contested_needs_half_of_games_and_a_big_enough_window() -> None:
    assert "contested" in tags(games_present=50)
    assert "contested" not in tags(games_present=49)
    assert "contested" not in tags(games=19, games_present=19)  # window too small


def test_blind_and_late_use_pick_timing_shares() -> None:
    assert tags(early_picks=5) == ["blind"]
    assert tags(early_picks=4) == []
    assert tags(late_picks=8) == ["late"]
    assert tags(late_picks=7) == []
    assert tags(picks=4, early_picks=4, late_picks=4) == []  # under 5 picks: no timing tags


def test_flex_needs_two_real_roles() -> None:
    assert "flex" in tags(role_picks={"mid": 6, "bot": 4})
    assert "flex" not in tags(role_picks={"top": 9, "bot": 1})  # one stray game is role noise
    assert "flex" not in tags(role_picks={"mid": 3, "bot": 1})  # too few known picks
    assert "flex" in tags(role_picks={"top": 10, "jungle": 2})  # 2 picks at 16.7% counts


def test_top_bot_flex_needs_a_bigger_share() -> None:
    # Role inference swaps top and bot ~5% of the time: 2 of 10 could be noise, 3 of 10 is not.
    assert "flex" not in tags(role_picks={"bot": 8, "top": 2})
    assert "flex" in tags(role_picks={"bot": 7, "top": 3})
    assert "flex" in tags(role_picks={"bot": 8, "mid": 2})  # other pairs keep the 15% rule


def test_tag_order_is_stable() -> None:
    assert tags(games_present=60, early_picks=6, role_picks={"mid": 5, "top": 5}) == ["contested", "blind", "flex"]


# ---- league bundle --------------------------------------------------------------------------


def test_league_ignores_invalid_games_and_counts_sides(bundles: Path) -> None:
    lcs = _load(bundles / "leagues" / "lcs.json")
    assert lcs["window"]["games"] == 3
    assert lcs["window"]["patches"] == ["16.10", "16.9"]
    sides = lcs["sides"]
    assert (sides["blueWinRate"]["k"], sides["blueWinRate"]["n"]) == (3, 3)
    assert (sides["firstPickWinRate"]["k"], sides["firstPickWinRate"]["n"]) == (1, 3)
    assert (sides["firstPickOnRed"]["k"], sides["firstPickOnRed"]["n"]) == (2, 3)


def test_league_champion_stats(bundles: Path) -> None:
    lcs = _load(bundles / "leagues" / "lcs.json")
    azir = next(c for c in lcs["champions"] if c["champion"] == "Azir")
    assert (azir["presence"]["k"], azir["presence"]["n"]) == (3, 3)
    assert (azir["pickRate"]["k"], azir["banRate"]["k"]) == (2, 1)
    assert azir["picks"] == {"blue": 1, "red": 1}  # G1 A on blue, G2 A on red
    assert azir["bans"] == {"blue": 0, "red": 1}  # G3 B (red) bans it
    assert (azir["winRate"]["k"], azir["winRate"]["n"]) == (1, 2)
    assert (azir["firstRotationPick"]["k"], azir["firstRotationPick"]["n"]) == (2, 2)
    assert list(azir["bySlot"]) == ["B1"]
    assert (azir["earlyPick"]["k"], azir["earlyPick"]["n"]) == (2, 2)
    assert (azir["latePick"]["k"], azir["latePick"]["n"]) == (0, 2)
    assert list(azir["roles"]) == ["mid"] and azir["roles"]["mid"]["k"] == 2
    assert azir["tags"] == []  # 2 picks and a 3-game window: too little evidence for any tag
    assert lcs["tagRules"]["minPicks"] == 5
    assert (azir["bySlot"]["B1"]["k"], azir["bySlot"]["B1"]["n"]) == (1, 2)


# ---- team bundle ----------------------------------------------------------------------------


def test_team_record_roster_and_pool(bundles: Path) -> None:
    a = _load(bundles / "teams" / f"{A}.json")
    assert (a["record"]["k"], a["record"]["n"]) == (2, 3)
    assert [p["role"] for p in a["roster"]] == list(ROLES)
    mid = next(p for p in a["roster"] if p["role"] == "mid")
    azir = next(c for c in mid["pool"] if c["champion"] == "Azir")
    assert (azir["winRate"]["k"], azir["winRate"]["n"]) == (1, 2)
    assert azir["lastPatch"] == "16.10"
    orders = {(x["side"], x["pickOrder"]): (x["winRate"]["k"], x["winRate"]["n"]) for x in a["bySideAndPickOrder"]}
    assert orders == {("blue", "first"): (1, 1), ("red", "first"): (0, 1), ("blue", "second"): (1, 1)}


def test_team_bans_by_and_against(bundles: Path) -> None:
    a = _load(bundles / "teams" / f"{A}.json")
    against_blue = {b["champion"]: b["rate"] for b in a["bans"]["against"]["blue"]}
    # G3: A is blue, B bans Azir at step 1. A played 2 games on blue (G1, G3).
    assert (against_blue["Azir"]["k"], against_blue["Azir"]["n"]) == (1, 2)
    assert a["bans"]["by"]["blue"] and a["bans"]["by"]["red"]


def test_team_first_rotation_picks(bundles: Path) -> None:
    a = _load(bundles / "teams" / f"{A}.json")
    first = {p["champion"]: p for p in a["firstRotationPicks"]["first"]}
    assert (first["Azir"]["rate"]["k"], first["Azir"]["rate"]["n"]) == (2, 2)
    assert first["Azir"]["wins"] == 1


# ---- pairs and game-of-series splits --------------------------------------------------------


@pytest.fixture(scope="module")
def series_bundles(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Seven games: three game 1s, two game 2s, one game 3, one game 4. A always drafts first."""
    root = tmp_path_factory.mktemp("pairs")
    data, derived, out = root / "data", root / "derived", root / "out"
    numbers = [1, 2, 3, 4, 1, 2, 1]
    games, drafts = [], []
    for i, number in enumerate(numbers):
        gid = f"{i}0000000-0000-0000-0000-000000000000"
        champs = [f"C{i}{s:02d}" for s in range(20)]
        if i < 6:
            champs[6], champs[9] = "Lucian", "Milio"  # both A's picks (B1, B2) in six games
        if i < 5:
            champs[0], champs[1] = "Azir", "Vi"  # A bans Azir, B bans Vi, in five games
        if i == 5:
            champs[0] = "Azir"  # Azir banned once more, without Vi
        if i == 6:
            champs[6], champs[7] = "Lucian", "Milio"  # on opposite teams: not a pair
        games.append(
            ["lol", f"s{i}", gid, number, "SR", "16.9", f"2026-05-0{i + 1}T18:00:00Z", "true", A]
            + [A, "Team A", "blue", 0, B, "Team B", "red", 0, 1, "true"]
        )
        for step, ((drafter, action), champ) in enumerate(zip(DRAFT_ORDER, champs, strict=True), start=1):
            drafts.append(
                {
                    "series_id": f"s{i}",
                    "game_id": gid,
                    "session": 1,
                    "sequence": step,
                    "action": action,
                    "team_id": A if drafter == "first" else B,
                    "champion": champ,
                    "step": step,
                    "drafter": drafter,
                    "alignment": "exact",
                }
            )
    _write_csv(
        data / "lol" / "series.csv",
        ["series_id", "event", "stage", "scheduled_start", "teams", "file"],
        [[f"s{i}", "LCS - Split 2", "Regular", "2026-05-01", "A vs B", "x"] for i in range(7)],
    )
    _write_csv(
        data / "meta" / "games.csv",
        "title series_id game_id game_number map patch started_at finished winner_team_id team1_id team1_name "
        "team1_side team1_score team2_id team2_name team2_side team2_score session session_valid".split(),
        games,
    )
    _write_csv(
        data / "meta" / "rosters.csv",
        "title series_id game_id game_number team_id team_name side player_id player_name character_id "
        "character_name participation_status session".split(),
        [["lol", "s0", games[0][2], 1, A, "Team A", "blue", "p", "P", "", "Lucian", "active", 1]],
    )
    _write_csv(
        data / "meta" / "teams.csv",
        "title team_id name other_names series_count events first_seen last_seen".split(),
        [["lol", A, "Team A", "", 4, "LCS", "", ""], ["lol", B, "Team B", "", 4, "LCS", "", ""]],
    )
    _write_csv(
        data / "meta" / "players.csv",
        "title player_id name other_names latest_team_id latest_team_name team_ids series_count first_seen "
        "last_seen".split(),
        [["lol", "p", "P", "", A, "Team A", A, 1, "", ""]],
    )
    derived.mkdir(parents=True)
    pl.DataFrame(drafts).write_parquet(derived / "draft_actions.parquet")
    player = {"series_id": "s0", "game_id": games[0][2], "session": 1, "team_id": A, "side": "blue", "player_id": "p"}
    rest = {"player_name": "P", "champion": "Lucian", "role": "bot", "role_method": "signals"}
    counts = {"minion_kills": 0, "monster_kills": 0, "early_samples": 0}
    pl.DataFrame([{**player, **rest, **counts}]).write_parquet(derived / "game_players.parquet")
    build(connect(data, derived), out, min_patches=1, min_team_games=1, min_league_games=1)
    return out


def test_splits_by_game_of_the_series(series_bundles: Path) -> None:
    lcs = _load(series_bundles / "leagues" / "lcs.json")
    assert lcs["gamesByBucket"] == {"G1": 3, "G2": 2, "G3+": 2}  # games 3 and 4 share a bucket
    azir = next(c for c in lcs["champions"] if c["champion"] == "Azir")["byGame"]
    assert [(azir[b]["banRate"]["k"], azir[b]["banRate"]["n"]) for b in ("G1", "G2", "G3+")] == [(2, 3), (2, 2), (2, 2)]
    assert azir["G1"]["pickRate"]["k"] == 0 and azir["G1"]["presence"]["k"] == 2


def test_a_champion_absent_from_a_bucket_is_zero_of_the_games_played(series_bundles: Path) -> None:
    lcs = _load(series_bundles / "leagues" / "lcs.json")
    once = next(c for c in lcs["champions"] if c["champion"] == "C002")["byGame"]
    assert (once["G2"]["presence"]["k"], once["G2"]["presence"]["n"]) == (0, 2)


def test_champion_pairs_are_same_team_and_need_five_games(series_bundles: Path) -> None:
    lcs = _load(series_bundles / "leagues" / "lcs.json")
    pairs = [(p["a"], p["b"], p["together"]["k"], p["together"]["n"]) for p in lcs["pairs"]]
    assert pairs == [("Lucian", "Milio", 6, 7)]
    team_a = _load(series_bundles / "teams" / f"{A}.json")
    assert [(p["a"], p["b"], p["together"]["k"]) for p in team_a["pairs"]] == [("Lucian", "Milio", 6)]
    assert _load(series_bundles / "teams" / f"{B}.json")["pairs"] == []


def test_ban_pairs_compare_with_chance(series_bundles: Path) -> None:
    lcs = _load(series_bundles / "leagues" / "lcs.json")
    assert [(p["a"], p["b"], p["together"]["k"]) for p in lcs["banPairs"]] == [("Azir", "Vi", 5)]
    assert lcs["banPairs"][0]["expected"] == 4.3  # Azir 6 of 7 first, Vi 5 of 7 second: 6 x 5 / 7


# ---- safety ---------------------------------------------------------------------------------


def test_bundles_contain_no_game_ids(bundles: Path) -> None:
    text = "".join(p.read_text(encoding="utf-8") for p in bundles.rglob("*.json"))
    for g in GAMES:
        assert g not in text
    assert "game_id" not in text and "series_id" not in text


def test_guard_rejects_per_game_data() -> None:
    with pytest.raises(ValueError, match="forbidden key"):
        assert_aggregate_only({"rows": [{"game_id": "x"}]})
    with pytest.raises(ValueError, match="game id"):
        assert_aggregate_only({"note": f"from {G1}"})
    assert_aggregate_only({"champion": "Azir", "rate": {"k": 1, "n": 2}})
