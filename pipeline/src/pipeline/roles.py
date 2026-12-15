"""Infer each player's role (top, jungle, mid, bot, support) in a game.

The GRID data has no role field: feed `roles` is always empty and player order shuffles.
So the role comes from what the player did in that game:

- jungle:  most neutral-monster kills
- support: of the other four, holds a support item (the support quest items), else fewest minion kills
- mid: of the other three, the one who spent most early-game time on the x = y diagonal
- bot:  of the last two, the one who shares the support's side lane early on
- top:  the other one

Early game = event positions between EARLY_FROM_MIN and EARLY_TO_MIN minutes. Both bases sit
on the x = y diagonal, so mid is the diagonal and the two side lanes are the two map edges
("edge_a": low y / high x, "edge_b": low x / high y). Which edge is the top lane is not
fixed across games in this data, so bot is found through the support instead of by geometry.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

ROLES = ("top", "jungle", "mid", "bot", "support")
ZONES = ("edge_a", "edge_b", "mid")

EARLY_FROM_MIN = 1.0
EARLY_TO_MIN = 5.0  # laning phase: later, supports roam and top/bot blur (tested 1.5-12: 84% vs 95%)

SUPPORT_ITEMS = frozenset(
    {
        "World Atlas",
        "Runic Compass",
        "Bounty of Worlds",
        "Celestial Opposition",
        "Bloodsong",
        "Dream Maker",
        "Solstice Sleigh",
        "Zaz'Zak's Realmspike",
    }
)


def lane_of(x: float, y: float) -> str:
    """Map zone for a position: base, edge_a, edge_b (the two side lanes), mid or jungle."""
    if x + y < 4000 or x + y > 25500:
        return "base"
    if (y < 3200 and x > 4000) or (x > 11800 and y < 11000):
        return "edge_a"
    if (x < 3200 and y > 4000) or (y > 11800 and x < 11000):
        return "edge_b"
    if abs(x - y) < 2200:
        return "mid"
    return "jungle"


@dataclass
class PlayerSignals:
    player_id: str
    minion_kills: int = 0
    monster_kills: int = 0
    has_support_item: bool = False
    lane_counts: Counter[str] = field(default_factory=Counter)

    def add_positions(self, positions: Iterable[tuple[float, float]]) -> None:
        for x, y in positions:
            self.lane_counts[lane_of(x, y)] += 1


@dataclass(frozen=True)
class RoleAssignment:
    role: str | None
    method: str  # "signals" | "partial" (no early positions) | "extra" (sixth player)


def _share(p: PlayerSignals, zone: str) -> float:
    total = sum(v for k, v in p.lane_counts.items() if k in ZONES)
    return p.lane_counts[zone] / total if total else 0.0


def assign_roles(team: Sequence[PlayerSignals]) -> dict[str, RoleAssignment]:
    """Roles for one team in one game. Expects five players; works with fewer."""
    remaining = list(team)
    out: dict[str, RoleAssignment] = {}
    if not remaining:
        return out

    # Jungle first: junglers can have fewer minion kills than supports, so the support
    # fallback below must not see the jungler.
    jungle = max(remaining, key=lambda p: p.monster_kills)
    out[jungle.player_id] = RoleAssignment("jungle", "signals")
    remaining.remove(jungle)
    if not remaining:
        return out

    supports = [p for p in remaining if p.has_support_item]
    support = supports[0] if len(supports) == 1 else min(supports or remaining, key=lambda p: p.minion_kills)
    out[support.player_id] = RoleAssignment("support", "signals")
    remaining.remove(support)
    if not remaining:
        return out

    if not any(_share(p, z) > 0 for p in remaining for z in ZONES):
        for p in remaining:
            out[p.player_id] = RoleAssignment(None, "partial")
        return out

    # More than five players (a substitution) leaves the weakest lane fits unassigned.
    if len(remaining) > 3:
        remaining = sorted(remaining, key=lambda p: -sum(p.lane_counts[z] for z in ZONES))[:3]

    mid = max(remaining, key=lambda p: _share(p, "mid"))
    out[mid.player_id] = RoleAssignment("mid", "signals")
    sides = [p for p in remaining if p is not mid]

    support_edge = "edge_a" if support.lane_counts["edge_a"] >= support.lane_counts["edge_b"] else "edge_b"
    method = "signals" if support.lane_counts[support_edge] > 0 else "partial"
    if sides:
        bot = max(sides, key=lambda p: _share(p, support_edge))
        out[bot.player_id] = RoleAssignment("bot", method)
        for p in sides:
            if p is not bot:
                out[p.player_id] = RoleAssignment("top", method)
    for p in team:
        out.setdefault(p.player_id, RoleAssignment(None, "extra"))
    return out


def main_roles(game_roles: Iterable[tuple[str, str | None]]) -> dict[str, tuple[str, float, int]]:
    """Per player: (most common role, share of games in that role, games with a known role)."""
    counts: dict[str, Counter[str]] = {}
    for player_id, role in game_roles:
        if role is not None:
            counts.setdefault(player_id, Counter())[role] += 1
    result: dict[str, tuple[str, float, int]] = {}
    for player_id, c in counts.items():
        role, n = c.most_common(1)[0]
        total = sum(c.values())
        result[player_id] = (role, n / total, total)
    return result
