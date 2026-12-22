---
sessionId: session-261214-220728-1peb
---

# T04 Spec

Draft content for `docs/tasks/T04-lab-cards.md`, following `docs/tasks/_template.md`. No repository files have been written.

# T04: Lab lines, cards, sketches and readouts

**Where:** WebStorm · **Agent:** Junie · **Status:** todo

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

## Done when
- [ ] Engine tests cover sparse sketches, legality, existing sequential drafts and conservative branch matching; store and UI behavior are validated with synthetic data.
- [ ] Lines and cards follow their objects, support intended edits and survive reload; moving, reconnecting, deleting and undoing do not corrupt links.
- [ ] Board summaries and evidence update as actions or selected teams change; missing data is not presented as zero.
- [ ] `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm check-data` pass.
- [ ] Browser-check and capture a screenshot of a populated canvas; check reload and keyboard interaction.
- [ ] Update `docs/STATUS.md` and add a `BUILD_LOG.md` entry.

## Out of scope
- T02b pipeline metrics, T03a curated kit tags, Planner promotion, live draft mode, new licensed-data extracts, automatic picks and predictive win-probability claims.

# Technical Design

### Current state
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
  Canvas[Lab canvas] --> Store[Shared Zustand store]
  Store --> Model[Shared model]
  Store --> Engine[Draft engine]
  Canvas --> Evidence[Aggregate bundle loader]
  Evidence --> Bundles[League and team bundles]
  Store --> Planner[Future Planner]
```

### Prerequisites and risks
`.git/HEAD` currently names `t03-lab-board`, not `t04-lab-cards`. No Git commands were run, and the working-tree state cannot be reliably verified this way: the user must verify it and arrange the requested branch before any future file edits. tldraw and Zustand persist separately, so reconciliation must be non-destructive and tested across reload and undo. Existing T03 board-orphan cleanup is a separate follow-up except where necessary to prevent broken T04 links.

# Testing and Status

### Validation
- Write engine tests first: out-of-order steps, replacement, gaps versus skipped bans, duplicates, per-party lockouts, no-ban warnings, switching modes, and conservative trigger/branch behavior. Keep existing sequential and First Selection tests passing.
- Exercise storage migration, card and line create/edit, binding/rebinding, deletion/undo, duplication and reload with synthetic fixtures. Verify both same-board and multiple-board independence.
- Browser-check slot selection, accessible controls, role assignment, evidence updates, missing or zero-sample data and low-evidence styling; save a screenshot. Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm check-data` separately.

### Other status items
- T02b and T03a remain separate unfinished tasks; T03a requires human review. They are not prerequisites for displaying existing aggregates and are not included in T04.
- `docs/STATUS.md` still lists documentation and pipeline setup as incomplete. The local tldraw documentation files and bundle index exist, but their freshness and the full pipeline setup have not been verified; do not mark the checklist complete on that basis.
- The tldraw deployment license and demo-story choice remain open. No files have been changed, and no Git commands have been run.

# Delivery Steps

### ✓ Step 1: Record the T04 spec and extend shared persistence
The template-based T04 spec and shared object persistence are ready for implementation.

- Before any edits, have the user verify the working tree and put the repository on `t04-lab-cards`; do not run Git commands.
- Create `docs/tasks/T04-lab-cards.md` from the proposed spec.
- Extend `draftStore.ts` with persisted line, comp and piece records, and migrate version-1 state without losing existing boards.
- Add focused persistence and migration checks with synthetic data.

### ✓ Step 2: Implement legal out-of-order board sketches
A board supports sequential drafts and legal, editable sparse sketches.

- Add test-first pure engine operations for sparse steps, replacement, removal and Fearless legality.
- Make branch evaluation conservative on gaps and retain existing sequential behavior.
- Update `DraftBoardShapeUtil.tsx`, `Palette.tsx` and the store for slot selection, role assignment, mode switching and clear feedback.
- Test gaps, skipped bans, duplicates, lockouts, undo and existing draft flows.

### * Step 3: Connect boards with editable lines
Coaches can connect boards with persisted, editable conditional arrows.

- Add tldraw v4 arrow bindings and line-ID-backed trigger and note editing in the Lab.
- Synchronize line endpoints with board IDs and handle reconnect, missing shapes, copy, deletion and undo non-destructively.
- Verify moving boards, reloading the canvas and restoring deleted shapes.

###   Step 4: Add reusable comp, piece and team cards
The canvas supports editable comp and piece cards and read-only team profile cards.

- Add ID-backed shape utilities and creation controls for all three card types.
- Bind comp and piece edits to shared store objects; load team profiles by team ID from aggregate bundles.
- Verify card editing, independent instances, pointer interaction and persistence across reload.

###   Step 5: Add evidence-backed live board readouts
Selected-board summaries and contextual champion and team evidence update with the draft.

- Extend `bundles.ts` with typed team loading and convert available rates to `EvidenceRef` values.
- Display current picks, bans, assigned roles, warnings and contextual evidence with sample sizes and patch windows; handle unavailable and low-evidence data.
- Browser-check and screenshot the completed canvas; run the specified validation commands.
- Update `docs/STATUS.md` and `BUILD_LOG.md` with actual outcomes and remaining work.