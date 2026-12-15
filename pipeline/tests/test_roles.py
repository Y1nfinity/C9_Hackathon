"""Role inference on synthetic games (no GRID data)."""

from collections import Counter

from pipeline.roles import PlayerSignals, assign_roles, lane_of, main_roles

MID = (7000.0, 7200.0)
EDGE_A = (9000.0, 1500.0)  # low y / high x
EDGE_B = (1500.0, 9000.0)  # low x / high y
JUNGLE = (4000.0, 8500.0)


def player(pid: str, *, minions: int = 150, monsters: int = 5, support_item: bool = False, at=None, n: int = 10):
    p = PlayerSignals(pid, minion_kills=minions, monster_kills=monsters, has_support_item=support_item)
    if at is not None:
        p.add_positions([at] * n)
    return p


def team(top_edge, bot_edge):
    return [
        player("top", at=top_edge),
        player("jg", minions=20, monsters=200, at=JUNGLE),
        player("mid", at=MID),
        player("adc", at=bot_edge),
        player("sup", minions=30, support_item=True, at=bot_edge),
    ]


def roles_of(result):
    return {pid: a.role for pid, a in result.items()}


def test_lane_zones():
    assert lane_of(500, 500) == "base"
    assert lane_of(14500, 14200) == "base"
    assert lane_of(*MID) == "mid"
    assert lane_of(*EDGE_A) == "edge_a"
    assert lane_of(*EDGE_B) == "edge_b"
    assert lane_of(*JUNGLE) == "jungle"


def test_assigns_all_five_roles():
    r = roles_of(assign_roles(team(top_edge=EDGE_A, bot_edge=EDGE_B)))
    assert r == {"top": "top", "jg": "jungle", "mid": "mid", "adc": "bot", "sup": "support"}


def test_bot_follows_the_support_whichever_edge_it_is():
    r = roles_of(assign_roles(team(top_edge=EDGE_B, bot_edge=EDGE_A)))
    assert r["adc"] == "bot" and r["top"] == "top"


def test_support_without_item_falls_back_to_fewest_minions():
    players = team(top_edge=EDGE_A, bot_edge=EDGE_B)
    players[4].has_support_item = False
    assert roles_of(assign_roles(players))["sup"] == "support"


def test_no_positions_leaves_lanes_unknown():
    players = [
        player("a"),
        player("b"),
        player("c"),
        player("jg", monsters=200),
        player("sup", minions=10, support_item=True),
    ]
    result = assign_roles(players)
    assert result["jg"].role == "jungle" and result["sup"].role == "support"
    assert {result[p].method for p in "abc"} == {"partial"}
    assert {result[p].role for p in "abc"} == {None}


def test_sixth_player_is_left_unassigned():
    players = team(top_edge=EDGE_A, bot_edge=EDGE_B) + [player("sub", at=JUNGLE, n=1)]
    result = assign_roles(players)
    assert result["sub"].role is None and result["sub"].method == "extra"
    assert Counter(a.role for a in result.values() if a.role) == Counter(
        {"top": 1, "jungle": 1, "mid": 1, "bot": 1, "support": 1}
    )


def test_main_roles_majority_and_share():
    games = [("p1", "top"), ("p1", "top"), ("p1", "bot"), ("p1", None), ("p2", "mid")]
    assert main_roles(games) == {"p1": ("top", 2 / 3, 3), "p2": ("mid", 1.0, 1)}
