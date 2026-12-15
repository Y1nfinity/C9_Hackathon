# T04: Lab lines, cards, sketches and readouts

**Where:** WebStorm · **Agent:** Junie · **Status:** in progress (audited Dec 15)

## Goal
Let coaches sketch legal drafts out of order, connect alternative boards, create reusable draft cards and inspect live, sourced evidence.

## Read first
- `docs/STATUS.md`, `docs/design.md`, `docs/tasks/T03-lab-board-shape.md`.
- Skills: `tldraw-shape`, `draft-rules`, `stat-evidence`, `grid-data`, `frontend-design`, `webapp-testing`, `build-log`.
- `docs/vendor/tldraw-llms-*.txt`; `packages/model/src/index.ts`; `packages/engine/src/{draft,board,branch}.ts`; `apps/web/src/{store/draftStore.ts,lab/LabCanvas.tsx,lab/Palette.tsx,lab/shapes/DraftBoardShapeUtil.tsx,data/bundles.ts}`.

## Build
1. Extend the shared persisted store for lines, comps and pieces. Shapes retain object IDs and view state only; team profiles come from aggregate bundles.
2. Add a sketch mode to the existing board: select any slot, fill, replace or remove it, assign pick roles and reject duplicate champions or Fearless-locked picks. Preserve sequential mode and engine-owned legality.
3. Connect boards with bound arrows backed by `Line` objects, editable triggers and notes. Keep endpoints and bindings consistent when moving, reconnecting or deleting shapes.
4. Create editable comp and piece cards and read-only team profile cards using shared model IDs. Support creation and editing from the Lab.
5. Show a live selected-board summary, champion presence/pick/ban evidence, and selected-team ban and first-rotation evidence. Each displayed statistic carries its sample size and patch window; handle missing bundles and low evidence clearly.

## Progress (audit, Dec 15)

Checked against the code and in a browser, not just the plan's ticks. Nothing here is committed yet.

| Build item | State | Notes |
| --- | --- | --- |
| 1. Shared store | done | Lines, comps, pieces by id; version 1 saves migrate to version 2 |
| 2. Sketch mode | works, 3 fixes in A | Any slot, replace, remove, roles, legality in the engine; `matchBranch` ignores actions after a gap |
| 3. Lines | works, 4 fixes in A | Arrow creates a `Line`; trigger and note editing, move, copy, reload, delete board + undo all work; reconnecting an arrow is unit-tested only |
| 4. Comp, piece, team cards | not started | Store actions for comps and pieces exist; no shapes or UI |
| 5. Live readouts | not started | No team bundle loader, no `EvidenceRef` use, no board team ids |

### Remaining work, in order

**A. Finish sketch mode and lines**
- [ ] Slots block the canvas: an arrow or drag that starts on a slot does nothing, in both modes. In sequential mode render a plain element (as T03 did); in sketch mode only stop the pointer event while the select tool is active.
- [ ] In sketch mode the B5/R5 row slides about 13 px under the footer, because the hint and four buttons wrap. Shorten the footer or make the board taller.
- [ ] Show the trigger on the arrow itself ("if they pick Azir"); today it is only visible in the Lines panel.
- [ ] Trigger champion is free text and the engine compares names exactly, so "azir" never matches. Use a champion picker, and mark a line with no champion as incomplete.
- [ ] Deleting an arrow keeps its `Line` (needed for undo), but the Lines list still shows it. Mark such lines "not on canvas" and add a Delete button.
- [ ] Duplicating a board (Ctrl+D) makes two shapes with one `boardId`, so editing one edits both. Copy the board in the store and give the new shape its own id. (Already in T03, but lines need it: "copy this board, then branch".)
- [ ] Changing only the role of a filled slot does nothing until the champion is clicked again, and "No role" can't clear one.

**B. Cards** (one shape per file in `lab/shapes/`, copy the DraftBoard pattern)
- [ ] `CompCardShapeUtil`: name, role to champion, identity, win condition.
- [ ] `PieceCardShapeUtil`: name, kind, actions, note.
- [ ] `loadTeam(teamId)` with types in `data/bundles.ts`, then `TeamProfileCardShapeUtil` (read-only): roster, pools, bans, first rotation.
- [ ] Create buttons in the Lab; duplicating a card copies its object, as for boards.

**C. Readouts**
- [ ] Optional team ids on `Board`, with a picker.
- [ ] One helper that turns a bundle rate into an `EvidenceRef`; one component that shows value, n, patch window and low evidence.
- [ ] Selected-board summary, champion presence/pick/ban, and the team's bans and first rotation for the board's side and pick order.

**D. Close out**
- [ ] The "Done when" list below, including the screenshot.

## Done when
- [ ] Engine tests cover sparse sketches, legality, existing sequential drafts and conservative branch matching; store and UI behavior are validated with synthetic data.
- [ ] Lines and cards follow their objects, support intended edits and survive reload; moving, reconnecting, deleting and undoing do not corrupt links.
- [ ] Board summaries and evidence update as actions or selected teams change; missing data is not presented as zero.
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm check-data` pass.
- [ ] Browser-check and capture a screenshot of a populated canvas; check reload and keyboard interaction.
- [ ] Update `docs/STATUS.md` and add a `BUILD_LOG.md` entry.

## Out of scope
- T02b pipeline metrics, T03a curated kit tags, Planner promotion, live draft mode, new licensed-data extracts, automatic picks and predictive win-probability claims.

## Technical Design

### State before T04
`DraftBoardShapeUtil` already renders actions by explicit step, but `draftStore.play`, `applyAction` and `matchBranch` use `actions.length` as progress. `draftStore.ts` persists boards, tags and league only. `bundles.ts` loads league aggregates but not team bundles; `build_bundles.py` writes team files as `teams/<teamId>.json`.

### Contracts and behavior
- Keep `Board.actions: DraftAction[]` as the single source, sorted by unique `step`; missing steps are gaps and an explicit `champion: null` is only a skipped ban. Add an optional persisted board mode, defaulting existing boards to sequential, plus optional team IDs for board-specific readouts.
- Add pure engine operations to set/replace/remove a specific sketch step. Validate against `DRAFT_ORDER`, the other occupied slots and party-specific Fearless lockouts; preserve the existing warning for an ineffective locked-out ban. Sequential entry uses the first missing step and cannot resume while later slots exist. Sketch undo removes the highest occupied step, clearly labelled; removing a selected slot remains available.
- For branch matching, derive the longest contiguous prefix for progress and trigger evaluation; later speculative actions must not advance or resolve a branch. Check occupied later slots when determining blocked responses. Preserve existing behavior for contiguous drafts.
- Extend the persisted Zustand state with ID-keyed `Line`, `Comp` and `Piece` records and versioned migration/defaults. Team profiles remain read-only bundle data. Restore existing version-1 boards unchanged.
- A line stores its `fromBoardId`, `toBoardId`, trigger and note in the shared store. Use supported tldraw v4 arrow bindings between board shapes and attach only the line ID to the canvas representation. Provide editing for existing `Trigger` variants. Synchronize endpoint changes and safely reconcile missing, copied, deleted and restored shapes without silently deleting shared data needed by undo.
- Comp cards edit name, role-to-champion assignments, identity and win condition; piece cards edit name, kind, actions and note. Team profile cards select a bundle by team ID and show its roster and applicable evidence. Use the existing shape utility conventions and stop pointer propagation for interactive controls.
- Add typed team bundle loading and convert non-null aggregate rates to `EvidenceRef` values at the presentation boundary. Show `value`, `n`, patch window and low-evidence state; label side and first/second-drafter context. Omit unsupported game-number splits and flat win rates. Missing, loading and zero-sample results are explicit unavailable states.

### Files
- Add `docs/tasks/T04-lab-cards.md` and focused Lab card/readout components under `apps/web/src/lab/`.
- Modify `packages/model/src/index.ts`, relevant `packages/engine/src/` modules and tests, `apps/web/src/store/draftStore.ts`, `apps/web/src/lab/{LabCanvas,Palette}.tsx`, `apps/web/src/lab/shapes/DraftBoardShapeUtil.tsx`, `apps/web/src/data/bundles.ts` and Lab styles.
- Update `docs/STATUS.md` and `BUILD_LOG.md` after implementation; do not generate or commit raw GRID data.

### Architecture
```mermaid
graph LR
  Canvas[Canvas] --> Store[Shared Zustand store]
  Store --> Model[Shared model]
  Store --> Engine[Draft engine]
  Canvas --> Evidence[Aggregate bundle loader]
  Evidence --> Bundles[League and team bundles]
  Store --> Planner[Future Planner]
```

### Prerequisites and risks
The user verified the working tree and arranged the requested `t04-lab-cards` branch before edits; no Git commands were run. tldraw and Zustand persist separately, so reconciliation must be non-destructive and tested across reload and undo. Existing T03 board-orphan cleanup is a separate follow-up except where necessary to prevent broken T04 links.

## Testing and Status

### Validation
- Write engine tests first: out-of-order steps, replacement, gaps versus skipped bans, duplicates, per-party lockouts, no-ban warnings, switching modes, and conservative trigger/branch behavior. Keep existing sequential and First Selection tests passing.
- Exercise storage migration, card and line create/edit, binding/rebinding, deletion/undo, duplication and reload with synthetic fixtures. Verify both same-board and multiple-board independence.
- Browser-check slot selection, accessible controls, role assignment, evidence updates, missing or zero-sample data and low-evidence styling; save a screenshot. Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm check-data` separately.

### Other status items
- T02b and T03a remain separate unfinished tasks; T03a requires human review. They are not prerequisites for displaying existing aggregates and are not included in T04.
- `docs/STATUS.md` lists documentation and pipeline setup as incomplete. The local tldraw documentation files and bundle index exist, but their freshness and the full pipeline setup have not been verified; do not mark the checklist complete on that basis.
- The tldraw deployment license and demo-story choice remain open.