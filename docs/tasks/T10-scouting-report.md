# T10: Opponent scouting report

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** in progress (branch `t10-scouting`) · **Due:** Dec 28

## Goal
One page per team that reads as a scouting report: who plays what, how they draft by side and pick order, what they ban and what gets banned against them, the pairs they lean on, every number with its n. It covers the "Macro Scouting" half of the hackathon category, which today has no page of its own, and it feeds the Lab: any champion or pair goes onto the canvas in one click.

## Read first
- `docs/STATUS.md`; skills `stat-evidence`, `grid-data`, `frontend-design`, `webapp-testing`, `build-log`
- Code: `apps/web/src/data/bundles.ts` (`TeamBundle`), `apps/web/src/lab/evidence.ts` (`evidence`, `teamBans`, `teamFirstRotation`, `pairEvidence`), `apps/web/src/planner/readouts.ts` (`budgetFor`), `apps/web/src/lab/labActions.ts` (`addTokens`, `createContainer`), `apps/web/src/nav.ts`

## Build
1. **Pure report builder** (`apps/web/src/scouting/report.ts`, tests first): from a team bundle and its league bundle, a `ScoutingReport` of `EvidenceRef`s:
   - record overall and by side x pick order (missing combinations absent, never 0)
   - per player, in role order: games, comfort picks (pool sorted by games, then last patch; never by win rate), each with games and last patch
   - bans by them and against them, per side, each beside the league's ban rate for the same champion, and "more than the league" when the team's rate is at least 1.5x the league's, with 3 or more bans
   - first-rotation picks per pick order
   - their pairs (n >= 3), most common first
2. **Scouting view**, a third tab beside Lab and Planner, loaded on first use:
   - team picker grouped by league; it opens on the selected series' opponent
   - sections in the order a coach reads before a series: how they draft, players, bans, first rotation, pairs, notes
   - window and games under the title; low-evidence numbers greyed; empty sections say "no games"
3. **Into the Lab.** "Add to Lab" on any champion adds an icon labelled them, with the player's role and name as a note, in a loose "from scouting" area to the right of the board (never into the selected container, which the coach can't see from Scouting). "Comfort picks to a container" makes one container named for the team, with each player's top 3 as "them, maybe" by role, and the container's opponent set.
4. **Notes.** A free-text scouting note per team, saved in the store (version 7) and shown in the Planner beside that opponent.
5. **Links.** The Planner's series header gets "Scout <opponent>"; the Lab's reading shows "Scout" next to the opponent once a container's teams are set.

## Done when
- [x] Report builder tests on a hand-made bundle: ordering, missing combinations, the 1.5x rule, empty roster
- [x] Store migration test (version 6 opens unchanged)
- [x] Browser check: open from the Planner on Team Liquid, add a champion and a comfort-picks container to the Lab, write a note and reload
- [x] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data && pnpm review --fail-on high` pass
- [x] `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- New pipeline stats (per-team game-number splits, pick timing): the page uses what the bundles hold today.
- Comparing two teams side by side.

## As built

- **Report builder:** `scouting/report.ts`, 6 tests. A ban is "well above" the league at 1.5x its rate with 3 or more bans (the spec first said n >= 5 games; counting bans is what matters, since a team has 6 to 19 games on a side). Comfort picks: 6 per player, by games, then last patch, then name. Works without a league bundle (no comparison shown).
- **Scouting view:** `scouting/ScoutingView.tsx`, a lazy-loaded third tab (9 KB). Opens on the team from a "Scout" link, else the selected series' opponent, else the first LCS team. Sections: how they draft (side x pick order, first rotation) and notes with pairs side by side, then players full width, then the two ban cards.
- **Into the Lab:** clicking any champion adds a loose token (them, the player's role, the player's name as a note) to a "from scouting" grid right of the board, 5 across; pairs have "add both", bans add as a ban. "Show in the Lab" selects what was added. "Comfort picks to a Lab container" makes a container of each player's top 3 as maybes, opponent set, and opens it in Reading.
- **Lab fix found on the way:** the Lab is hidden while another view shows, so its canvas has no size; zooming to a container after one frame sometimes ran against an empty viewport and left the camera at 800%. The Lab now waits until the canvas is laid out and tells tldraw its size before zooming, and switches the side panel to Reading when it's asked to show a container (this also affects the Planner's "Open in Lab").
- **Notes:** store version 7 `scoutNotes` (strings only survive migration; empty text deletes). Shown under the series header in the Planner beside "Scout <opponent>".
- **Links:** Planner series header; Lab reading Setup shows "Scout <team>" once the container has an opponent.
- **Checked in a browser:** 13 checks (`scouting.py`): open from the Planner on Team Liquid, add a champion, write a note, comfort container at a sane zoom, show added tokens, reload, switch team, notes kept per team. The 44 earlier checks still pass.

