# T06: Playbook editor and Promote from the Lab

**Where:** WebStorm · **Agent:** Claude Agent or Junie, engine first · **Status:** built Dec 21 on `t05-planner-series`, with the recommended default (playbooks point at containers)

## Goal
A coach selects a tree of Lab containers, clicks **Promote**, and gets a playbook for one game of the series: the root container is the opening position, each "continues" arrow is a variation with its trigger, and the coach marks a main line. The Planner shows it as a tree (React Flow) and reads it like a chess opening book. This is the link between the two halves of the product, so it's the part of T05-T07 to protect if time runs short.

## Read first
- `docs/STATUS.md`; `docs/tasks/T04-lab-cards.md` ("What the Planner will need"); `docs/tasks/T05-planner-series.md`
- Skills: `draft-rules`, `stat-evidence`, `frontend-design`, `webapp-testing`, `build-log`
- Code: `packages/engine/src/reading.ts` (`continuations`, `resolveContainer`, `readContainer`, `draftKey`), `packages/engine/src/branch.ts` (`matchBranch`), `packages/engine/src/series.ts` (T05), `packages/model/src/index.ts` (`Playbook`, `Branch`, `Trigger`)

## Decision to confirm before starting (recommended default below)
**A playbook points at Lab containers; it doesn't copy them.** The design rule is "two views over one store", and Promote was always meant to work "without copying anything". So:

```ts
export interface Playbook {
  id: string;
  name: string;
  seriesId: string;
  gameNumber: number;
  /** The opening position: a Lab container. Branches are the "continues" arrows below it. */
  rootContainerId: string;
  /** Container ids the coach marked as the main line, root first. */
  mainLine: string[];
  note?: string;
}
```

- Branches are **derived**, not stored: `branchesOf(data, playbook)` walks `continuations` from the root and returns `Branch[]` for `matchBranch`. Editing a trigger or a note in the Planner edits the Lab `Line` or `Container`, so the canvas updates too.
- `Branch.response` changes from `DraftAction[]` to `(TokenLabels & { champion })[]` with `by` set: the child container's **own** tokens. This keeps us/them through a change of pick order (DraftAction stores first/second, which breaks when pick order flips between games) and allows responses without a slot. Update `matchBranch`'s blocked-response check and its tests to match.
- Cost: a Lab edit later changes the plan. That is intended (one product), but T07 freezes a copy when a live draft starts.

If Alex prefers copies (a frozen playbook that the Lab can't change), store `branches` on the playbook at Promote time instead, and keep everything else in this spec.

## Build
1. **Model and engine (tests first), `packages/engine/src/playbook.ts`:**
   - `promotable(data, containerIds)`: is the selection one tree (one root, every other container continues from another in the selection)? If not, say why: two roots, a container whose parent isn't selected, a disabled container, an ignored arrow (loop or second parent, from `continuations`).
   - `branchesOf(data, playbook)`: root branch with trigger `always`; one branch per arrow, `parentId` = the parent container's branch, `trigger` = the line's trigger, `response` = the child's own counted tokens, `note` = line note + container note.
   - `transpositions(readings)`: containers whose `draftKey` matches, so the tree can show "same draft as …".
   - Tests: a 3-level tree, a selection with two roots, a missing parent, a disabled middle container, a pick-order flip between games keeping responses on the right team, transpositions.
2. **Store.** `playbooks: Record<string, Playbook>`; deleting a container that a playbook uses doesn't delete the playbook, it shows "container missing". Store version bump with a migration test.
3. **Promote in the Lab.** A "Promote" button when containers are selected. It asks which series and game (or creates a series), runs `promotable`, and shows the reasons inline when it can't. On success it sets `SeriesGamePlan.playbookId` and offers "Open in Planner".
4. **Playbook editor (Planner).** Add `@xyflow/react`. Tree laid out top-down from the root:
   - each node is a container's reading in short form: our picks and bans, theirs, problems count, `withSeriesLocks` applied for that game so Fearless conflicts show up;
   - each edge shows its trigger in words ("if they ban Orianna"); clicking it edits the trigger with the existing champion picker and line editor;
   - mark or unmark the main line; main line drawn bold, sidelines thin;
   - evidence chips on each node (presence and ban rate for the trigger champion in this game-number bucket), each with n;
   - "Show in Lab" jumps to the container on the canvas.
5. **Templates.** Three starters that create Lab containers and arrows, then promote them: match-ban trade, R3 block play, double blind at B2/B3. Templates hold labels only, no stats.

## Done when
- [ ] Engine tests above pass, written first; existing `matchBranch` tests updated, none deleted
- [ ] Promote a 3-container tree from the example canvas; edit a trigger in the Planner and see it on the canvas arrow, and the reverse
- [ ] Bad selections give a reason, never a broken playbook
- [ ] Reload keeps playbooks; a deleted container shows as missing, and undo in the Lab brings it back
- [ ] `pnpm typecheck && pnpm test && pnpm build && pnpm check-data` pass; screenshot of a promoted tree
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## Out of scope
- Live mode (T07). Auto-generated branches or suggested responses. Containers inside containers.

## As built

- **Decision taken:** the recommended default. A playbook stores `rootContainerId` and `mainLine`; `branchesOf` reads the branches from the Lab each time. A branch's id is its container's id. `Branch.response` is `PlannedToken[]` (token labels with `by: Party`), and `matchBranch` now takes `Branch[]`.
- **`promotable`:** the root is the selected container with no selected container above it; the playbook is the root and everything below it, so selecting only the opening is enough. A root that continues from an unselected container is allowed (it starts from what that holds) and noted. Containers that are off are left out with their subtree.
- **Engine tests:** 15 in `playbook.test.ts`, plus 2 new `matchBranch` tests for planned tokens keeping their team.
- **UI:** "Promote to a playbook" in the Lab's reading panel (one container, or several selected); `PlaybookEditor` (React Flow tree, main line, trigger editing with the Lab's `LineEditor`, node details with the trigger champion's evidence for this game of the series, "Show in Lab"); `PlaybookCard` on each game; three templates that lay out empty containers in the Lab and promote them.
- **Checked in a browser:** 20 checks covering promote, tree, main line, editing an arrow from the Planner, a full game 1 draft, a Fearless refusal in game 2, export, reload, import and a template.
