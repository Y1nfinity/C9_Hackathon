---
name: draft-rules
description: League of Legends tournament draft rules (20-step pick/ban order, Full and Soft Fearless, 2026 First Selection) and how GRID data records drafts. Use when writing or testing anything in packages/engine, the draft board, live draft mode, or pipeline code that reads draft actions.
---

# Draft rules

The engine (`packages/engine`) is the only place these rules are implemented. UI and pipeline code call the engine; they never re-implement order or legality.

## The 20-step order

"First" is the team that picks first; "second" is the other team. Picks are labelled B1-B5 (first) and R1-R5 (second) even when sides differ, as broadcasts and coaches do.

| Steps | Phase | Order |
| --- | --- | --- |
| 1-6 | Ban phase 1 | first, second, first, second, first, second (3 bans each) |
| 7-12 | Pick phase 1 | B1, R1, R2, B2, B3, R3 |
| 13-16 | Ban phase 2 | second, first, second, first (2 bans each) |
| 17-20 | Pick phase 2 | R4, B4, B5, R5 |

`DRAFT_ORDER` in `packages/engine/src/draftOrder.ts` encodes this and is tested. Don't redefine it elsewhere.

## Legality

- A champion can be picked or banned at most once per game, by either team.
- A step can be skipped only as a "no ban" (a ban step with `champion: null`). Picks can't be empty in a finished draft.
- Fearless lockouts apply to picks only. Banning a locked-out champion is allowed but pointless; the engine should warn rather than block.

## Fearless (series rule)

- **Full Fearless:** a champion picked by *either* team in an earlier game of the series can't be picked by *anyone* for the rest of the series.
- **Soft Fearless:** a team can't pick a champion *it* picked in an earlier game; the opponent still can.
- **Off:** normal draft, no lockouts.
- Bans never create lockouts. Lockouts carry across games within one series only.
- Which mode a league uses is a setting on the series plan, not hard-coded.

## First Selection (2026)

The team with side choice can take either map side or pick order; the opponent gets the other. So side (blue/red) and drafter (first/second) are two separate fields on every game. Never assume blue = first.

## How GRID records drafts

- Each game's final full state (`includesFullState: true`, last one per feed session) has `games[].draftActions` with `sequenceNumber`, `type` ("ban" | "pick"), `drafter.id` (team id) and `draftable.name` (champion).
- **Skipped bans are missing, and `sequenceNumber` is not the draft step.** GRID drops a skipped ban and numbers the remaining actions 1..N with no gaps; 13 valid games of about 1,700 are like this. Always use the `step` column from `pipeline/src/pipeline/draft.py` (`assign_steps`), never `sequenceNumber`.
- **A few feeds record actions slightly out of order across teams** (2 games). `assign_steps` then places each team's k-th ban or pick in its k-th slot and marks the rows `alignment = "by-team"`. Exact alignments are marked `"exact"`.
- **Which team drafted first:** the team that made the first *pick*. Not the first action (that team may have skipped its first ban) and not blue side.
- **First Selection is real in the data:** in 2026 LEC and LCS games the first drafter was on red side in 97 of 232 and 143 of 212 games. 2025 games (all leagues) never are. Side and drafter are always separate fields.
- **Roles are not in the data directly.** `meta/rosters.csv` row order is NOT role order (168 of 252 regular players appear in different positions across games). The player order in a feed's `teams[].players[]` looked like top-jungle-mid-bot-support in one file but is unverified. Until verified across files, infer each player's role from the champions they play most (and confirm with the coach-facing UI letting them correct it).
- Names can carry stray spaces (e.g. `"Loki "`). Trim player, team and champion names on read.

## Testing

Write the test first. Cover: full legal draft, duplicate champion, wrong drafter for a step, Full vs Soft lockouts across a 5-game series, and a no-ban step. For pipeline alignment: skipped bans in each phase, first drafter skipping its opening ban, and out-of-order recording.
