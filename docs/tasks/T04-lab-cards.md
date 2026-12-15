# T04: Freeform Lab (tokens, containers, yellow lines)

**Where:** WebStorm · **Agent:** Claude Agent or Junie, one step per session · **Status:** steps 1 and 2 done, step 3 next (spec rewritten Dec 15)

Replaces the earlier "line arrows, cards, sketch mode" spec. The code built under it is in commit `b914245`; see "What we keep".

## Goal
The Lab is a place to explore. Coaches throw champion icons anywhere on an infinite canvas, label them as loosely or precisely as they like, and draw in yellow over the top. Boxing any part of the canvas turns it into a **container**: one experiment, which the app reads as a draft and explains.

For the demo: a messy, Caedrel-style canvas on the left, and a clear reading of each idea on the right.

## Principles
1. **The canvas accepts anything.** No action is refused for being an illegal draft. The engine describes problems; it never blocks.
2. **Labels carry meaning, position doesn't.** Where an icon sits inside a container is never read.
3. **Half-finished is normal.** Every label is optional, and a container with one icon still gets a reading.
4. **The coach decides.** No win probability, no "best" draft, no ranking of containers (AGENTS.md rule 5).
5. **The Lab explores, the Planner commits.** Series rules, game order and the final playbook belong to the Planner.

## Words we use

| Word | Meaning |
| --- | --- |
| Token | One champion icon on the canvas. The same champion can appear many times |
| Label | What a token means: us/them, pick/ban/maybe, slot, role, free text |
| Container | A box on the canvas that reads as one draft experiment |
| Continues | An arrow from container A to B: B starts from everything in A |
| Reading | What the engine says about a container |
| Version | One way to settle a container's "maybe" tokens |
| Ink | Yellow pen strokes |
| Piece | A saved, reusable group of tokens |

## Decisions (Alex, Dec 15)
- Position inside a container means nothing.
- Fearless locks belong to the container. The Planner handles Fearless across a series.
- Containers can't sit inside containers for now.
- Pieces must be usable on the canvas, not just readable.
- Tags: use the 29-tag file. Core tags show on icons, and opinion tags are marked as opinion.

## Read first
- `docs/STATUS.md`, `docs/design.md`; skills `tldraw-shape`, `draft-rules`, `stat-evidence`, `frontend-design`, `webapp-testing`, `build-log`
- `packages/model/src/index.ts`; `packages/engine/src/{draft,branch,tags}.ts`
- `apps/web/src/lab/{LabCanvas,LineEditor,Palette,lineReconciliation}.ts*`; `apps/web/src/store/{draftStore,persistedState}.ts`
- **The vendored tldraw docs are newer than our tldraw.** We run 4.5.12; `pnpm fetch-docs` downloads docs for the latest release (5.7). `BaseFrameLikeShapeUtil` and `OverlayUtil` don't exist in 4.5.12. Check every API against the types in `node_modules/tldraw`. Don't upgrade tldraw inside this task.

## Model (`packages/model`)

```ts
export interface Token {
  id: string;
  champion: ChampionId;
  /** null = loose on the canvas, in no experiment */
  containerId: string | null;
  by?: Party;                        // us | them
  as?: "pick" | "ban" | "maybe";     // "maybe" = a possible pick, by either team
  /** Draft step 1-20. The UI shows "B1", "R3" or "ban 2". */
  step?: number;
  role?: Role;
  notes?: string[];                  // free text: "first pick", "bait", "only if Azir is gone"
}

export interface Container {
  id: string;
  name: string;
  note?: string;
  enabled: boolean;                  // off = greyed out and not read
  ourSide?: Side;
  ourDrafter?: Drafter;
  teams?: { us?: string; them?: string };
  lockedOut: Lockouts;               // Fearless "already picked"
}

/** Derived from ink: our record of which tokens a stroke touches. */
export interface InkLink { id: string; tokenIds: string[] }   // not built yet: step 6
```

- `Line`: rename `fromBoardId`/`toBoardId` to `fromId`/`toId`. A line between two containers means "continues". Trigger and note stay as they are.
- `Piece`: replace `actions` with `tokens` (labels only, no ids). Add kind `"comp"` with optional `identity` and `winCondition`. (The separate `Comp` type was removed in step 1.)
- `Board` stays, for the tidy view (step 7).
- Store version 4 (step 1 took version 3). The migration keeps boards and tag edits, renames line fields, and converts any saved pieces.

## How the canvas and the store fit together
The store holds the truth, so the Planner can read an experiment without opening the canvas. The canvas only says what is where.

- **Token:** a custom shape `champion-token` with props `tokenId`, `rev`, `w`, `h`.
- **Container:** tldraw's built-in `frame` shape with `meta.containerId` and `meta.rev`, the same pattern arrows already use with `meta.lineId`. Subclass `FrameShapeUtil` for our header and summary, and `FrameShapeTool` for the "Container" tool. Keeping the type `frame` matters: 4.5.12 hard-codes frame behaviour (selection, erasing, resizing) to that type.
- **Membership:** a sync step, extended from today's `reconcileLineArrows`, writes `token.containerId` from the nearest container ancestor of its shape. It must look at every page, not just the current one.
- **No nesting:** refuse frames, and groups that contain a frame, both on drop and when a new container is drawn around one. A container drawn over another takes only loose tokens and ink.
- **Undo covers labels.** Labels live in our store, which tldraw's undo doesn't see. Each label edit saves a snapshot under the next `rev` and bumps `rev` on the shape inside one history mark. When undo or redo changes `rev`, sync restores that snapshot. Snapshots last for the session only. Containers work the same way.
- **Copies:** a duplicated token, container or arrow arrives with the original's id. Sync gives the copy a new id and copies the data.
- **Deletes:** sync marks the record as not placed, so undo can bring it back, and readings ignore it. Unplaced records are cleared on the next load, once both stores have loaded. Skip the clean-up if the canvas is empty but the store isn't.

Proved in a throwaway project on 4.5.12 (Dec 15): custom frame header, dropping tokens in, refusing nested containers on drop and on draw, `rev` surviving undo and redo, copies carrying ids, ink drawn inside a container belonging to it, arrows binding two containers, and delete plus undo restoring a container with its tokens.

## Reading a container (`packages/engine/src/experiment.ts`)
Pure TypeScript, test-first, no UI or canvas imports.

**1. Resolve.** Follow "continues" arrows to the root and merge from the root down.
- A child's token replaces an inherited token with the same champion or the same step. The reading lists what it replaced.
- Fearless locks are inherited too, because a continuation is the same game. The child can add more.
- A container continues from at most one other. Extra incoming arrows, loops and arrows to itself are ignored and reported.
- A disabled container isn't read, and neither is anything that continues from it.

**2. Work out pick order.** Use `ourDrafter` if it's set. Otherwise infer it from labelled steps: our pick at B2 means we draft first. Report a conflict if the labels disagree.

**3. Report problems** (never block):
- a champion used twice, or two champions in one step
- a step that belongs to the other team, or a ban label on a pick step
- a pick that is Fearless-locked for that team
- more than 5 picks or 5 bans for a team
- two of our picks with the same role
- unlabelled tokens, listed as "not counted"

**4. Versions.** Group "maybe" tokens by team and step, or by team and role when there's no step. One choice per group makes a version. Drop versions that use a champion twice or break a Fearless lock. Show the count, and list at most 50. A maybe with no step or role is listed but not multiplied.

**5. Describe the comp.** Core kit tags across our picks with the champions behind each one, then tags nobody brings from a short fixed list: hard engage, frontline, waveclear, disengage. Opinion tags are marked.

Roles come from the token's label first, then the champion's most-played role in the league bundle, marked "usually". The caller passes that lookup in, so the engine stays free of data.

## Build: one session each

### 1. Tags (this is T03a): done Dec 15, review pending
As built: `docs/tasks/T03a-kit-tags.md`. `resolveTags` now returns `core` and `via` for each tag, so tokens can use it directly.

- Source: `data/champion_tags.json` (173 champions, 29 tags). Convert it into `apps/web/src/data/kitTags.json`: display-name keys, plus `core`, `via`, `group`, `basis` and `definition`. Leave the "beats" and "pairs with" rules out of the app.
- Move saved tag edits from the 11 placeholder ids to the new ones.
- Test: every champion matches the bundles, every tag id exists.
- Alex reviews the 193 core tags on the 60 most-picked champions first. The rest are marked unreviewed.

### 2. Free canvas: done Dec 15
As built, where it differs from the plan or the next steps need to know:
- **Files:** `labSync.ts` (store and canvas in step, no tldraw in it), `labActions.ts` (what buttons and keys do), `labels.ts` (what a label change means), `LabelBar.tsx`, `shapes/ChampionTokenShapeUtil.tsx`, `shapes/ContainerShapeUtil.tsx`. `packages/engine/src/experiment.ts` has `slotLabel`, `nthStep`, `inferOurDrafter` and `countTokens`; step 3 builds on it.
- **Keys:** `C` container tool, `D` pen, `A` arrow. With icons selected: `U` `T` `P` `B` `M` `1`-`5`, `L` to type a label, `Shift+C` to box them. With a container selected: `Enter` renames. `Shift+Enter` steps into a container or back out, then `Tab` moves along.
- **Number keys** need to know who drafts first. They use the container's `ourDrafter`, then slots already labelled in it, then assume we do. Step 3 should add a control for `ourDrafter`.
- **Arrows attach to containers, never to icons,** so an arrow dropped on an icon joins the container around it. An arrow with a loose end, or from a container to itself, isn't a line.
- **Ink** belongs to the container it starts in and moves with it, but isn't cut off at the edge.
- **Old boards are read-only.** Slot filling, sketch mode and "New board" are gone from the app; the engine functions behind them are still there and tested.
- **Two browser tabs** stay in step: each reloads the store when the other saves.
- **Known gaps:** a container that grows to fit more icons can cover one below it, and the label bar can cover a nearby header. `InkLink` waits for step 6.

Original plan:
- Drag champions from the palette to the canvas, or click to add one to the selected container or the middle of the view. Show the icon, or the name when offline.
- A token shows team colour, pick (solid), maybe (dashed), ban (struck through), slot, role and free-text labels. Never rely on colour alone.
- A small label bar appears above the selection and works on many tokens at once. Keys while only tokens are selected: `U` us, `T` them, `P` pick, `B` ban, `M` maybe, `1`-`5` slot. These override tldraw's own `T` and `B` only in that case.
- Container tool: draw a box, or select tokens and choose "Make container". Rename, disable, and collapse to a one-line summary.
- Yellow pen: tldraw's draw tool, yellow by default.
- Remove "New board" from the toolbar. Boards already on a canvas still load.

### 3. Readings
- `experiment.ts` parts 1 to 3 and 5, with no versions yet.
- Container header: name and a short status such as "3 bans, 4 picks, 2 to check".
- Side panel: the full reading. Clicking a problem selects its tokens.
- Fearless: an "Already picked" list on the container, for both teams or one. "Add picks from another container" copies them in once, using `fearlessLockouts` (Full by default).

### 4. Branching and comparing
- An arrow between containers becomes a "continues" line. Reuse the line editor, and show the trigger on the arrow ("if they ban Orianna"), drawn from the store and not copied into the shape.
- The trigger champion is a picker, not free text; the engine matches names exactly.
- Inherited tokens show as small, faded icons in the child's header, so it's clear what it starts from.
- Versions (part 4), with "Split into containers" to turn a version into its own child.
- Compare 2 to 4 containers side by side, with differences marked.

### 5. Pieces
- Save any selection or whole container as a piece: name, kind, note.
- Drop a piece on the canvas or into a container. Its tokens arrive labelled, in a simple grid, as independent copies.
- Kind "comp" adds identity and win condition.

### 6. Evidence (after T02b)
- Ink that touches two of our picks shows how often they were played together. Any other stroke is just a note. Store the result as an `InkLink`.
- Add evidence to readings: presence, pick and ban rates, the chosen opponent's bans and first rotation, and game-number splits.
- A team card showing roster, pools, bans and first rotation.
- Every number is an `EvidenceRef` with n and patch window. Missing data says so and never shows as 0. Remove the flat win rate from the palette tooltip.

### 7. Tidy view and close-out
- "Open as draft board" shows a container on the existing board when its steps are known. "Turn into container" does the reverse.
- A finished example canvas to load for the demo.
- Final checks below.

**If time runs short,** cut the tidy view, then the team card, then "Split into containers". Steps 2 to 4 are the Lab and aren't optional.

## What the Planner will need
Not built here, but step 3 and 4 code must allow it. The Planner reads Lab experiments the way a chess player reads an opening book, as a guide through the draft:

| Chess | DraftGraph |
| --- | --- |
| Position | A resolved container |
| Variation | A "continues" arrow and its trigger |
| Main line and sidelines | Chosen by the coach in the Planner |
| Annotation | Container and line notes |
| Transposition | Two containers that resolve to the same draft |

So the Lab must provide:
- readings that come from the store alone, with no canvas needed
- ids that don't change, and one parent per container
- structured triggers, so a line becomes a `Branch` and the child's own tokens become its `response`
- a key for a resolved draft that ignores token order and position, so matching drafts can be spotted

The series itself (game order, sides, Fearless carried from game to game) lives only in the Planner.

## What we keep from `b914245`
- **Keep:** the persisted store and migrations, tag manager, palette filters, line editor, arrow reconciliation, `fearlessLockouts`, branch matching.
- **Keep for the tidy view:** `DraftBoardShapeUtil` (now read-only) and `setSketchAction` in the engine.
- **Removed in step 1:** the `Comp` type and its store actions, and the 11 placeholder tags. Junie's plan for the old spec moved to `docs/archive/`.
- **Removed in step 2:** the "New board" form, slot filling and sketch mode in the app.

## Done when
- [ ] Engine tests cover resolve and override rules, loops, extra parents, disabled containers, pick-order inference, every problem in part 3, versions and the 50 limit, and inherited locks.
- [ ] Sync tests cover drop in and out, copies, delete and undo, label undo and redo, groups, refused nesting, several pages, reload and clean-up.
- [ ] Moving tokens around inside a container never changes its reading.
- [ ] Version 2 and 3 saves open with their boards, lines and tag edits intact.
- [ ] `pnpm typecheck && pnpm test && pnpm build` pass. Alex runs `pnpm check-data`.
- [ ] Checked by hand with a screenshot: a canvas with 60 or more tokens, 6 containers, branching and ink, still smooth to pan and readable when containers are collapsed.
- [ ] Labelling works by keyboard alone.
- [ ] `BUILD_LOG.md` and `docs/STATUS.md` updated after every step.

## Out of scope
- Anything in the Planner, including series-wide Fearless and playbooks (T05, T06), and live mode (T07).
- Containers inside containers, meaning based on position, reading handwriting or shapes in ink.
- Win predictions, suggested picks, chat or LLM features.
- Upgrading tldraw.
