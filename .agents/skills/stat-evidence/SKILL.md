---
name: stat-evidence
description: How every statistic in this project is computed, labelled and shown (sample size, patch window, shrinkage, low-evidence flags, Fearless context). Use when computing stats in the pipeline or displaying any number in the web app.
---

# Stats and evidence

Coaches trust numbers they can check. Every number in the app must be traceable to its games.

## Rules

1. **Every stat is an `EvidenceRef`** (`packages/model`): `statKey`, `value`, `n`, `patchWindow`, optional `teamId`, `lowEvidence`. The UI always shows n next to the value, for example `62% (n=13)`.
2. **Default window is the last 3 patches the team played, not the current patch.** One patch is too thin: the latest patch in the data (16.17) has 45 games across all leagues, a handful per team. Champion-level league stats (presence, pick and ban rates) pool all leagues in the window, labelled; team stats use only that team's games. The user can narrow to one patch or widen to the season. Every bundle and every stat records its window, e.g. `16.15-16.17`.
3. **Never show one flat win rate.** Under Fearless, a champion's record depends on which game of the series it was played in. Break results down by game number and pick slot where n allows, and label it.
4. **Shrink small samples** toward the league average with a beta-binomial prior: `(wins + a) / (n + a + b)`, where `a / (a + b)` is the league rate and `a + b` = 10 by default. Show the raw value and n too.
5. **Flag low evidence.** `lowEvidence: true` when n < 5. The UI greys it out rather than hiding it.
6. **Side splits carry a warning.** Side win rates swing by league and event; show them with n, never as a recommendation.
7. **Only valid results count.** Use games where `session_valid` and `finished` are true.
8. **Slot and series context matter.** Example from the data: Azir won 50% of games as a B1 pick (n=145) but 30% as R1 (n=66). Never merge slots into one win rate without saying so.
9. **Aggregates only leave the machine.** Bundles hold rates and counts, not per-game rows (see the grid-data skill).

## Standard stat keys

| Key | Meaning |
| --- | --- |
| `presence` | Share of games where the champion was picked or banned |
| `pickRate`, `banRate` | Share of games picked / banned, with side split |
| `winRate` | Wins / games picked (valid games only) |
| `firstRotationPick` | Share of picks in steps 7-12 (use `step`, not GRID `sequenceNumber`) |
| `playerPool.games`, `playerPool.lastPlayed`, `playerPool.winRate` | Player-champion comfort |
| `banTrade` | When X is banned, the champion banned next by the other team |
| `pairRate` | How often two champions are picked together by one team |

Add new keys here when you add them in code.

## Tests

Hand-count a tiny synthetic example for each stat and assert the exact value and n.
