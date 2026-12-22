---
name: stat-evidence
description: How every statistic in this project is computed, labelled and shown (sample size, patch window, shrinkage, low-evidence flags, Fearless context). Use when computing stats in the pipeline or displaying any number in the web app.
---

# Stats and evidence

Coaches trust numbers they can check. Every number in the app must be traceable to its games.

## Rules

1. **Every stat is an `EvidenceRef`** (`packages/model`): `statKey`, `value`, `n`, `patchWindow`, optional `teamId`, `lowEvidence`. The UI always shows n next to the value, for example `62% (n=13)`.
2. **Windows, not the current patch.** One patch is too thin (16.17 has 45 games across all leagues). Team stats: the last 3 patches the team played, widened until at least 10 games (median 18). League stats: per league, its last 3 patches, widened until at least 60 games. Implemented in `build_bundles.choose_window`. Every bundle records its window (`label`, `patches`, `games`).
3. **Never show one flat win rate.** Under Fearless, a champion's record depends on which game of the series it was played in. Break results down by game number and pick slot where n allows, and label it.
4. **Shrink small win rates** with a beta-binomial prior toward 50%: `(wins + 5) / (n + 10)` (`build_bundles.win_rate`). Bundles carry the raw value, `k`, `n` and `shrunk`; the UI shows raw with n and can rank by shrunk.
5. **Flag low evidence.** `lowEvidence: true` when n < 5. The UI greys it out rather than hiding it.
6. **Side splits carry a warning.** Side win rates swing by league and event; show them with n, never as a recommendation.
7. **Only valid results count.** Use games where `session_valid` and `finished` are true.
8. **Slot and series context matter.** Example from the data: Azir won 50% of games as a B1 pick (n=145) but 30% as R1 (n=66). Never merge slots into one win rate without saying so.
9. **Aggregates only leave the machine.** Bundles hold rates and counts, not per-game rows (see the grid-data skill).

## Bundle fields (pipeline/src/pipeline/build_bundles.py)

Every rate is `{value, k, n, lowEvidence}`; every win rate adds `shrunk`.

| Bundle | Field | Meaning |
| --- | --- | --- |
| league | `sides.blueWinRate`, `firstPickWinRate`, `firstPickOnRed` | Side and pick-order results in the window |
| league | `champions[].presence` | Games where the champion was picked or banned / games |
| league | `pickRate`, `banRate`, `picks`/`bans` by side | Picks and bans, with blue/red counts |
| league | `winRate` | Wins / picks |
| league | `firstRotationPick` | Share of picks made in steps 7-12 (by `step`, not GRID `sequenceNumber`) |
| league | `bySlot.B1..R5` | Win rate per pick slot |
| team | `record`, `bySideAndPickOrder` | Team results overall and per side x pick order |
| team | `roster[]` (`role`, `games`, `pool[]`) | Players by main role; each champion's win rate and last patch |
| team | `bans.by` / `bans.against` per side | What the team bans, and what opponents ban against it |
| team | `firstRotationPicks.first` / `.second` | The team's steps 7-12 picks by pick order |
| league | `gamesByBucket`, `champions[].byGame.G1/G2/G3+` | Games, and presence, pick and ban rates, by game of the series. No win rates: too thin per game number |
| league | `pairs[]` (`a`, `b`, `together`) | Two champions on the same team, n = games in the window. Only listed from `minPairGames` (5) up; not listed means "fewer than 5", never 0 |
| league | `banPairs[]` (plus `expected`) | Two champions banned by opposite teams in steps 1-6. `expected` is the games chance alone would give: show it next to the count |
| team | `pairs[]` | The same for one team, from 3 games up. Show the count, not the rate: samples are tiny |
| league | `champions[].tags`, `roles`, `earlyPick`, `latePick` | Data-derived tags (below), role split of picks, pick-timing shares |

## Champion tags (computed per league window, `build_bundles.TAG_RULES`)

| Tag | Rule (all need >= 5 picks, except contested) |
| --- | --- |
| `contested` | Picked or banned in >= 50% of games; window >= 20 games |
| `blind` | >= 50% of picks at B1, R1 or R2 |
| `late` | >= 75% of picks in steps 17-20 (mostly supports and counterpicks) |
| `flex` | 2+ roles, each >= 15% and >= 2 picks; a top+bot-only split needs >= 25% (role inference swaps top/bot ~5%) |

Thresholds come from the real distributions (Dec 2026). Kit-based tags (dash, global, engage...) are not data-derived: they go in a hand-curated champion file (T03).

Add new fields here when you add them in code. In the app, `lab/evidence.ts` turns bundle fields into `EvidenceRef`s.

## Tests

Hand-count a tiny synthetic example for each stat and assert the exact value and n.
