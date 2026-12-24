# T13: Sharing and polish

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** built Dec 24 · **Due:** Jan 8 · **Cut first if late**

## Goal
Let a coach hand tonight's plan to the rest of the staff without touching their data, and smooth the rough edges in the hero flow.

## Build
1. **Share a series, read-only.** "Share" on a series packs the series, its playbooks and the containers they read into a file (and, when small enough, a link with the data in the URL fragment, compressed, so nothing goes to a server). Opening it shows a read-only view: series, budget, advisor, playbook trees and scouting notes, with "Copy into my workspace" as an explicit choice. Never merges into the viewer's data without asking.
2. **Undo for arrows:** trigger and note changes join the Lab's undo, like labels already do.
3. **Closest positions:** from live mode, open the playbook tree with that position selected and highlighted.
4. **Series locks in the Lab:** a container whose teams match a series can read with that series' locks for a chosen game ("Read as game 3"), so the Lab and the Planner agree.
5. **First-use guide:** five short hints on first open of each view (dismissable, remembered), pointing at the keys and at Promote.

## Done when
- [x] Share round trip in two browser profiles: the viewer's own data is untouched until they copy
- [x] Undo and redo of an arrow trigger; the closest position highlighted; a Lab reading with series locks
- [x] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Accounts, a server, real-time collaboration.

## As built

- **Design pass first** (rules in `docs/design.md`):
  - Tokens for space (8 steps), UI text (5 sizes), titles (4), weights (2), ink (3 steps), lines (2) and shape. A script moved 262 spacing values and 115 font sizes onto them; canvas shapes keep their geometry-bound sizes.
  - Quieter chrome: header line replaced by a hairline shadow, muted nav, softer dividers inside cards.
  - Labels: small, uppercase, `--ink-3`.
  - One button shape; consistent control height with a focus ring.
  - Side colours at different lightness (red `#d24c35`, blue `#2357c6`).
  - Tabular figures on number cells only, because this font widens hyphens with them on.
  - tldraw themed through `--tl-color-*`; its page menu and empty menu zone hidden.
  - The Scouting and Series pages centred on wide screens.
- **Share a series:** `share/pack.ts` (8 tests).
  - What a share holds: the series, its playbooks, and the containers they read, plus what those continue from. Also the tokens and lines inside those containers, and the scouting note on the opponent.
  - An unfinished live copy is dropped; a finished game's `played` copy and review are kept.
  - The link: deflate-raw into a `#share=` fragment, about 2.6k characters for the example (12k limit, otherwise the file).
  - The viewer (`share/SharedView.tsx`, lazy) is read-only: series, scouting note, per game the draft strip, playbook tree with main line, the review if any, the advisor without "choose", and the budget. The top nav is disabled underneath.
  - "Copy into my workspace" (`share/copyIn.ts`) draws the containers and arrows to the right of the viewer's canvas with new ids, saves the series and playbooks pointing at them, and appends the scouting note.
  - The Planner's Import also opens share files read-only.
- **Undo for arrows:** `changeLine` records a rev on the arrow, like labels do.
  - The sync restores a line's trigger and note when undo or redo brings an old rev back. An arrow with no rev stands for its line before the first edit (`base:<lineId>`).
  - Arrows from older files without `meta.lineId` are found through the sync's own pairing.
  - Notes save on blur, so each note is one undo step, and also when the panel closes while the field still has focus.
- **Closest positions:** from live mode's off-plan list, the playbook tree opens on that position, selected, centred and badged "Closest to the live draft".
- **Read as game N:** `Container.readAs`. In the Lab reading, "Read as a game of a series" lists series whose teams match the container.
  - The reading merges that series' locks before the game (`withReadAs`, 2 tests), so the Lab, the draft state and the Planner agree.
  - Series locks show as fixed chips saying which series and game they come from.
- **First-use hints:** `FirstUseHint.tsx`, one per view (Lab, Planner, live, Scouting, Review), remembered in browser storage.
  - The Lab hint waits for the first-run offer and floats in the canvas corner. The others are inline strips, the live one inside the entry column, so nothing is covered and live mode still fits 1366x768.
- **Checked in a browser:**
  - `share.py`: 18 checks, the round trip across two browser profiles; the viewer's data is unchanged until they copy.
  - `polish.py`: 16 checks covering hints, arrow undo and redo, read-as, closest position, and the locked nav.
  - The other 101 checks still pass. One of them (`flow.py`) now leaves the note field before checking the store.

