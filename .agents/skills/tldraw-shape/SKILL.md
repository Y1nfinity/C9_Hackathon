---
name: tldraw-shape
description: How to add or change a custom tldraw shape in the Lab canvas (champion token, container, line arrow, team profile card, draft board). Use for any work in apps/web/src/lab or anything that imports from tldraw.
---

# Custom tldraw shapes

The installed tldraw is **4.5.12**. APIs changed a lot between versions, so don't write tldraw code from memory. The downloaded docs describe the latest release (5.x): for example, `BaseFrameLikeShapeUtil` is in the docs but not in our version.

## Before writing code

1. Make sure the current docs are downloaded: `pnpm fetch-docs` writes `docs/vendor/tldraw-llms-docs.txt` and `docs/vendor/tldraw-llms-examples.txt`.
2. Search those files for the API you need (for example `ShapeUtil`, `BaseBoxShapeUtil`, `HTMLContainer`, `shapeUtils`, `T.` validators, `onBeforeCreate`) and copy the pattern from the closest example.
3. Check every API you use against the types in `node_modules/tldraw`. If they disagree with the docs, the types win.

## Rules for this project

- **Shapes hold ids, not data.** A draft board shape's props hold `boardId`; the board's actions live in the shared store (`packages/model` types). The shape reads from the store to render. This is what lets the Planner and the Lab stay in sync.
- **Draft rules come from the engine.** Shapes call `@c9/engine` to read or check a draft; they never encode draft order themselves.
- Custom shape typing in tldraw 4: augment `TLGlobalShapePropsMap` in `declare module "tldraw"` and use `TLShape<"type">` (see DraftBoardShapeUtil). Buttons inside a shape need `onPointerDown={stopEventPropagation}`.
- One shape per file in `apps/web/src/lab/shapes/`, named `<Name>ShapeUtil.tsx`, registered in one `shapeUtils` array passed to `<Tldraw>`.
- Declare props with tldraw's validators so saved canvases survive reloads; add a migration when props change.
- Interactive HTML inside a shape (buttons, inputs) must stop pointer events from starting canvas drags.
- Keep text 13px or larger at 100% zoom; boards must stay readable when zoomed out to 50%.

## The shapes we need

| Shape | Props and meta (ids and view state only) |
| --- | --- |
| ChampionToken | `tokenId`, `rev`, `w`, `h` |
| Container | tldraw's built-in `frame`, with `meta.containerId` and `meta.rev` (subclass `FrameShapeUtil`) |
| Line | tldraw's built-in `arrow`, with `meta.lineId` |
| DraftBoard | `boardId`, `w`, `h` (built in T03; kept for the tidy view) |

How these fit together, including undo and copies: `docs/tasks/T04-lab-cards.md`.

## Learned the hard way (tldraw 4.5.12)

- **Undo can't see our store.** Change a token or container only through `labActions.ts`, which saves a snapshot and bumps `rev` on the shape. Writing to the store directly breaks undo.
- **A frame can only be grabbed by its edge or a "label".** The container header is two label rectangles on purpose: with exactly one, a single click starts an edit and swallows every shortcut.
- **Dragging a child of a selected frame drags the frame.** `startContainerGestures` deselects the container first.
- **Two `setStyleForNextShapes` calls inside a reaction lose the first one.** Set both in one `updateInstanceState`.
- **Labels over the canvas** (arrow triggers, ink stats) are drawn from the store in `CanvasNotes.tsx`, through tldraw's `OnTheCanvas` slot. Don't copy their text into shapes.
- **Spreading a bigger object into a shape can pass typecheck and then crash.** tldraw rejects unknown keys when it runs, so pick out `x` and `y`.
- **Containers, arrows and icons made by code** go through `createContainer`, `continueFrom` and `addTokens` in `labActions.ts`, with one `markHistoryStoppingPoint` for the whole action.
- **Check in a browser.** All of these passed the unit tests.

## Done means

The shape renders, survives a page reload (`persistenceKey`), passes `pnpm typecheck`, and you checked it in the browser (webapp-testing skill) with a screenshot.
