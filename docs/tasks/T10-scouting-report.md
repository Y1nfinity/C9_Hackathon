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
   - bans by them and against them, per side, each beside the league's ban rate for the same champion, and "more than the league" when the team's rate is at least 1.5x the league's on n >= 5
   - first-rotation picks per pick order
   - their pairs (n >= 3), most common first
2. **Scouting view**, a third tab beside Lab and Planner, loaded on first use:
   - team picker grouped by league; it opens on the selected series' opponent
   - sections in the order a coach reads before a series: how they draft, players, bans, first rotation, pairs, notes
   - window and games under the title; low-evidence numbers greyed; empty sections say "no games"
3. **Into the Lab.** "Add to Lab" on any champion adds an icon labelled them, with the player's role and name as a note, into the selected container (or the view's centre). "Comfort picks to a container" makes one container named for the team, with each player's top 3 as "them, maybe" by role, and the container's opponent set.
4. **Notes.** A free-text scouting note per team, saved in the store (version 7) and shown in the Planner beside that opponent.
5. **Links.** The Planner's series header gets "Scout <opponent>"; the Lab's reading shows "Scout" next to the opponent once a container's teams are set.

## Done when
- [ ] Report builder tests on a hand-made bundle: ordering, missing combinations, the 1.5x rule, empty roster
- [ ] Store migration test (version 6 opens unchanged)
- [ ] Browser check: open from the Planner on Team Liquid, add a champion and a comfort-picks container to the Lab, write a note and reload
- [ ] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data && pnpm review --fail-on high` pass
- [ ] `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- New pipeline stats (per-team game-number splits, pick timing): the page uses what the bundles hold today.
- Comparing two teams side by side.
