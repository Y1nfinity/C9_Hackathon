"""Build the aggregate stats bundles the web app loads.

    uv run python -m pipeline.build_bundles

Run `pipeline.export_drafts` first. Writes apps/web/public/bundles/:
- index.json                 leagues and teams with their windows
- leagues/<league-slug>.json champion stats, tags, roles, slot win rates, splits by game of the series,
                             champion pairs, ban pairs, side and pick-order results
- teams/<team_id>.json       roster by role, player pools, bans, first-rotation picks, pairs, record

Bundles hold aggregates only (counts and rates with n). `assert_aggregate_only` fails the
build if a game id, series id or per-game row gets into one. See .agents/skills/stat-evidence.
"""

from __future__ import annotations

import argparse
import json
import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

import duckdb

from pipeline.config import BUNDLES_DIR
from pipeline.db import connect, read_sql

PRIOR_RATE = 0.5  # win rates shrink toward 50%
PRIOR_STRENGTH = 10  # a + b of the beta prior: weight of 10 imaginary games
LOW_EVIDENCE_N = 5

# Pairs are only listed once they've happened this often. Rarer ones are noise, and listing every
# one-off pair would come close to shipping per-game rows. The app reads "not listed" as "fewer".
MIN_PAIR_GAMES = 5
MIN_TEAM_PAIR_GAMES = 3
GAME_BUCKETS = ("G1", "G2", "G3+")

# Champion tags, computed per league window. Thresholds were set from the real distributions
# (Dec 2026): contested ~ top 10% of presence, blind ~ top 15-20% of early-pick share,
# late ~ top quartile of last-four-picks share. See .agents/skills/stat-evidence.
TAG_RULES: dict[str, Any] = {
    "minPicks": 5,
    "contested": {"minPresence": 0.5, "minWindowGames": 20},
    "blind": {"minEarlyShare": 0.5, "slots": ["B1", "R1", "R2"]},
    "late": {"minLateShare": 0.75, "steps": [17, 18, 19, 20]},
    # Role inference confuses top and bot ~5% of the time, so a top+bot split needs a bigger share.
    "flex": {"minRoles": 2, "minRoleShare": 0.15, "minRolePicks": 2, "topBotMinShare": 0.25},
}

DEFAULT_MIN_PATCHES = 3
DEFAULT_MIN_TEAM_GAMES = 10
DEFAULT_MIN_LEAGUE_GAMES = 60

FORBIDDEN_KEYS = {"game_id", "gameId", "series_id", "seriesId", "sequence"}
UUID_RE = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.IGNORECASE)


# ---- evidence -------------------------------------------------------------------------------


def rate(k: int, n: int) -> dict[str, Any]:
    """A share with its sample size, e.g. presence or ban rate."""
    return {"value": round(k / n, 4) if n else None, "k": k, "n": n, "lowEvidence": n < LOW_EVIDENCE_N}


def win_rate(wins: int, n: int) -> dict[str, Any]:
    """A win rate with n, plus a beta-binomial shrunk value toward PRIOR_RATE."""
    a = PRIOR_RATE * PRIOR_STRENGTH
    shrunk = (wins + a) / (n + PRIOR_STRENGTH)
    return {**rate(wins, n), "shrunk": round(shrunk, 4)}


# ---- champion tags ------------------------------------------------------------------------


def champion_tags(
    *,
    games: int,
    games_present: int,
    picks: int,
    early_picks: int,
    late_picks: int,
    role_picks: dict[str, int],
    rules: dict[str, Any] = TAG_RULES,
) -> list[str]:
    """Data-derived tags for one champion in one window. Order: contested, blind, late, flex."""
    tags: list[str] = []
    c = rules["contested"]
    if games >= c["minWindowGames"] and games_present / games >= c["minPresence"]:
        tags.append("contested")
    if picks >= rules["minPicks"]:
        if early_picks / picks >= rules["blind"]["minEarlyShare"]:
            tags.append("blind")
        if late_picks / picks >= rules["late"]["minLateShare"]:
            tags.append("late")
    known = sum(role_picks.values())
    f = rules["flex"]
    if known >= rules["minPicks"]:
        real_roles = [r for r, k in role_picks.items() if k >= f["minRolePicks"] and k / known >= f["minRoleShare"]]
        top_bot_only = set(real_roles) == {"top", "bot"}
        if len(real_roles) >= f["minRoles"] and (
            not top_bot_only or min(role_picks["top"], role_picks["bot"]) / known >= f["topBotMinShare"]
        ):
            tags.append("flex")
    return tags


# ---- windows --------------------------------------------------------------------------------


@dataclass(frozen=True)
class Window:
    patches: tuple[str, ...]  # most recent first
    games: int

    @property
    def label(self) -> str:
        if not self.patches:
            return ""
        return self.patches[-1] if len(self.patches) == 1 else f"{self.patches[-1]}-{self.patches[0]}"

    def to_json(self) -> dict[str, Any]:
        return {"label": self.label, "patches": list(self.patches), "games": self.games}


def choose_window(patch_games: Sequence[tuple[str, int]], min_patches: int, min_games: int) -> Window:
    """patch_games: (patch, games) most recent first. Take at least `min_patches` patches,
    then keep adding older ones until there are at least `min_games` games (or none are left)."""
    chosen: list[str] = []
    games = 0
    for patch, n in patch_games:
        if len(chosen) >= min_patches and games >= min_games:
            break
        chosen.append(patch)
        games += n
    return Window(tuple(chosen), games)


# The two windows a bundle can use. Fixed SQL, with every value passed as a parameter.
_WINDOW_SQL: dict[str, str] = {
    "league": "CREATE OR REPLACE TEMP TABLE win_games AS SELECT DISTINCT game_id FROM valid_games "
    "WHERE league = ? AND list_contains(?, patch)",
    "team": "CREATE OR REPLACE TEMP TABLE win_games AS SELECT DISTINCT game_id FROM team_games "
    "WHERE team_id = ? AND list_contains(?, patch)",
}


def _set_window(con: duckdb.DuckDBPyConnection, scope: Literal["league", "team"], key: str, patches: list[str]) -> None:
    con.execute(_WINDOW_SQL[scope], [key, patches])


def _rows(con: duckdb.DuckDBPyConnection, sql_name: str) -> list[dict[str, Any]]:
    cur = con.execute(read_sql(sql_name))
    cols = [c[0] for c in cur.description]
    return [dict(zip(cols, r, strict=True)) for r in cur.fetchall()]


# ---- bundles --------------------------------------------------------------------------------


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def _set_pairs(con: duckdb.DuckDBPyConnection, min_games: int, team_id: str | None) -> None:
    con.execute("SET VARIABLE min_pair_games = ?", [min_games])
    con.execute("SET VARIABLE team_id = ?", [team_id])


def league_bundle(con: duckdb.DuckDBPyConnection, league: str, window: Window) -> dict[str, Any]:
    _set_window(con, "league", league, list(window.patches))
    slots: dict[str, dict[str, Any]] = {}
    for r in _rows(con, "stats/league_slots"):
        slots.setdefault(r["champion"], {})[r["label"]] = win_rate(r["wins"], r["picks"])
    role_picks: dict[str, dict[str, int]] = {}
    for r in _rows(con, "stats/league_champion_roles"):
        role_picks.setdefault(r["champion"], {})[r["role"]] = r["picks"]

    bucket_games = {r["bucket"]: r["games"] for r in _rows(con, "stats/league_games_by_bucket")}
    by_game: dict[str, dict[str, dict[str, Any]]] = {}
    for r in _rows(con, "stats/league_champions_by_game"):
        by_game.setdefault(r["champion"], {})[r["bucket"]] = r

    def game_split(champion: str) -> dict[str, Any]:
        # A bucket the champion never appeared in is a real 0, as long as games were played in it.
        seen = by_game.get(champion, {})
        return {
            b: {
                key: rate(seen[b][col] if b in seen else 0, bucket_games[b])
                for key, col in (("presence", "games_present"), ("pickRate", "picks"), ("banRate", "bans"))
            }
            for b in GAME_BUCKETS
            if bucket_games.get(b)
        }

    champions = []
    for r in _rows(con, "stats/league_champions"):
        g = r["games"]
        roles = role_picks.get(r["champion"], {})
        known = sum(roles.values())
        champions.append(
            {
                "champion": r["champion"],
                "tags": champion_tags(
                    games=g,
                    games_present=r["games_present"],
                    picks=r["picks"],
                    early_picks=r["early_picks"],
                    late_picks=r["late_picks"],
                    role_picks=roles,
                ),
                "roles": {role: rate(k, known) for role, k in sorted(roles.items(), key=lambda kv: -kv[1])},
                "presence": rate(r["games_present"], g),
                "pickRate": rate(r["picks"], g),
                "banRate": rate(r["bans"], g),
                "picks": {"blue": r["picks_blue"], "red": r["picks_red"]},
                "bans": {"blue": r["bans_blue"], "red": r["bans_red"]},
                "winRate": win_rate(r["pick_wins"], r["picks"]),
                "firstRotationPick": rate(r["first_rotation_picks"], r["picks"]),
                "earlyPick": rate(r["early_picks"], r["picks"]),
                "latePick": rate(r["late_picks"], r["picks"]),
                "bySlot": slots.get(r["champion"], {}),
                "byGame": game_split(r["champion"]),
            }
        )

    sides = _rows(con, "stats/league_sides")
    by_side = {s: _sum(sides, lambda r, s=s: r["side"] == s) for s in ("blue", "red")}
    by_drafter = {d: _sum(sides, lambda r, d=d: r["drafter"] == d) for d in ("first", "second")}
    _set_pairs(con, MIN_PAIR_GAMES, None)
    pairs = [
        {"a": r["a"], "b": r["b"], "together": rate(r["together"], window.games)}
        for r in _rows(con, "stats/champion_pairs")
    ]
    ban_pairs = [
        {
            "a": r["a"],
            "b": r["b"],
            "together": rate(r["together"], window.games),
            "expected": round(r["expected"], 1),
        }
        for r in _rows(con, "stats/league_ban_pairs")
    ]
    first_on_red = sum(r["team_games"] for r in sides if r["drafter"] == "first" and r["side"] == "red")

    return {
        "league": league,
        "window": window.to_json(),
        "tagRules": TAG_RULES,
        "sides": {
            "blueWinRate": win_rate(by_side["blue"][1], by_side["blue"][0]),
            "firstPickWinRate": win_rate(by_drafter["first"][1], by_drafter["first"][0]),
            "firstPickOnRed": rate(first_on_red, by_drafter["first"][0]),
        },
        "gamesByBucket": {b: bucket_games[b] for b in GAME_BUCKETS if b in bucket_games},
        "minPairGames": MIN_PAIR_GAMES,
        "pairs": pairs,
        "banPairs": ban_pairs,
        "champions": champions,
    }


def _sum(rows: Iterable[dict[str, Any]], keep) -> tuple[int, int]:
    games = wins = 0
    for r in rows:
        if keep(r):
            games += r["team_games"]
            wins += r["wins"]
    return games, wins


def team_bundle(con: duckdb.DuckDBPyConnection, team_id: str, name: str, league: str, window: Window) -> dict[str, Any]:
    _set_window(con, "team", team_id, list(window.patches))
    con.execute("SET VARIABLE team_id = ?", [team_id])

    record = _rows(con, "stats/team_record")
    games = sum(r["games"] for r in record)
    wins = sum(r["wins"] for r in record)

    pools: dict[str, list[dict[str, Any]]] = {}
    for r in _rows(con, "stats/team_pools"):
        pools.setdefault(r["player_id"], []).append(
            {"champion": r["champion"], "winRate": win_rate(r["wins"], r["games"]), "lastPatch": r["last_patch"]}
        )

    roster = [
        {
            "playerId": r["player_id"],
            "name": r["player_name"],
            "role": r["main_role"],
            "games": r["games"],
            "pool": pools.get(r["player_id"], []),
        }
        for r in _rows(con, "stats/team_roster")
    ]

    side_games = {s: sum(r["games"] for r in record if r["side"] == s) for s in ("blue", "red")}
    bans: dict[str, dict[str, list[dict[str, Any]]]] = {
        "by": {"blue": [], "red": []},
        "against": {"blue": [], "red": []},
    }
    for r in _rows(con, "stats/team_bans"):
        bans[r["direction"]][r["team_side"]].append(
            {"champion": r["champion"], "rate": rate(r["bans"], side_games[r["team_side"]])}
        )

    drafter_games = {d: sum(r["games"] for r in record if r["drafter"] == d) for d in ("first", "second")}
    first_rotation: dict[str, list[dict[str, Any]]] = {"first": [], "second": []}
    for r in _rows(con, "stats/team_first_rotation"):
        first_rotation[r["drafter"]].append(
            {"champion": r["champion"], "rate": rate(r["picks"], drafter_games[r["drafter"]]), "wins": r["wins"]}
        )

    _set_pairs(con, MIN_TEAM_PAIR_GAMES, team_id)
    pairs = [
        {"a": r["a"], "b": r["b"], "together": rate(r["together"], games)} for r in _rows(con, "stats/champion_pairs")
    ]

    return {
        "teamId": team_id,
        "name": name,
        "league": league,
        "window": window.to_json(),
        "record": win_rate(wins, games),
        "bySideAndPickOrder": [
            {"side": r["side"], "pickOrder": r["drafter"], "winRate": win_rate(r["wins"], r["games"])} for r in record
        ],
        "roster": roster,
        "bans": bans,
        "firstRotationPicks": first_rotation,
        "minPairGames": MIN_TEAM_PAIR_GAMES,
        "pairs": pairs,
    }


# ---- safety ---------------------------------------------------------------------------------


def assert_aggregate_only(obj: Any, where: str = "bundle") -> None:
    """Fail if a bundle could carry per-game data: game/series id keys or UUID-shaped values."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in FORBIDDEN_KEYS:
                raise ValueError(f"{where}: forbidden key {k!r} (per-game data must not be shipped)")
            assert_aggregate_only(v, f"{where}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            assert_aggregate_only(v, f"{where}[{i}]")
    elif isinstance(obj, str) and UUID_RE.search(obj):
        raise ValueError(f"{where}: value looks like a game id: {obj!r}")


# ---- main -----------------------------------------------------------------------------------


def build(
    con: duckdb.DuckDBPyConnection,
    out_dir: Path,
    min_patches: int = DEFAULT_MIN_PATCHES,
    min_team_games: int = DEFAULT_MIN_TEAM_GAMES,
    min_league_games: int = DEFAULT_MIN_LEAGUE_GAMES,
) -> dict[str, Any]:
    built_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    index: dict[str, Any] = {"builtAt": built_at, "leagues": [], "teams": []}
    files: dict[Path, dict[str, Any]] = {}

    leagues = [r[0] for r in con.execute("SELECT DISTINCT league FROM valid_games ORDER BY 1").fetchall()]
    for league in leagues:
        patch_games = con.execute(
            "SELECT patch, count(*) FROM valid_games WHERE league = ? GROUP BY patch ORDER BY max(started_at) DESC",
            [league],
        ).fetchall()
        window = choose_window(patch_games, min_patches, min_league_games)
        bundle = league_bundle(con, league, window)
        files[out_dir / "leagues" / f"{slug(league)}.json"] = bundle
        index["leagues"].append({"league": league, "slug": slug(league), "window": window.to_json()})

    teams = con.execute(
        "SELECT tg.team_id, any_value(t.name), mode(tg.league) FROM team_games tg "
        "LEFT JOIN teams t USING (team_id) GROUP BY tg.team_id ORDER BY 2"
    ).fetchall()
    for team_id, name, league in teams:
        patch_games = con.execute(
            "SELECT patch, count(*) FROM team_games WHERE team_id = ? GROUP BY patch ORDER BY max(started_at) DESC",
            [team_id],
        ).fetchall()
        window = choose_window(patch_games, min_patches, min_team_games)
        bundle = team_bundle(con, team_id, name or team_id, league, window)
        files[out_dir / "teams" / f"{team_id}.json"] = bundle
        index["teams"].append(
            {"teamId": team_id, "name": name or team_id, "league": league, "window": window.to_json()}
        )

    files[out_dir / "index.json"] = index
    for path, bundle in files.items():
        assert_aggregate_only(bundle, path.name)
    for path, bundle in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(bundle, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    return index


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out", type=Path, default=BUNDLES_DIR)
    parser.add_argument("--min-patches", type=int, default=DEFAULT_MIN_PATCHES)
    parser.add_argument("--min-team-games", type=int, default=DEFAULT_MIN_TEAM_GAMES)
    parser.add_argument("--min-league-games", type=int, default=DEFAULT_MIN_LEAGUE_GAMES)
    args = parser.parse_args()

    index = build(connect(), args.out, args.min_patches, args.min_team_games, args.min_league_games)
    print(f"Wrote {len(index['leagues'])} league and {len(index['teams'])} team bundles to {args.out}")


if __name__ == "__main__":
    main()
