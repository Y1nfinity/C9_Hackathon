---
name: tldraw-shape
description: How to add or change a custom tldraw shape in the Lab canvas (draft board, champion token, line arrow, comp card, piece card, team profile card). Use for any work in apps/web/src/lab or anything that imports from tldraw.
---

# Custom tldraw shapes

The installed tldraw is **4.x**. APIs changed a lot between versions, so don't write tldraw code from memory.

## Before writing code

1. Make sure the current docs are downloaded: `pnpm fetch-docs` writes `docs/vendor/tldraw-llms-docs.txt` and `docs/vendor/tldraw-llms-examples.txt`.
2. Search those files for the API you need (for example `ShapeUtil`, `BaseBoxShapeUtil`, `HTMLContainer`, `shapeUtils`, `T.` validators, `onBeforeCreate`) and copy the pattern from the closest example.
3. Check the installed version's types in `node_modules/tldraw` if the docs and the code disagree.

## Rules for this project

- **Shapes hold ids, not data.** A draft board shape's props hold `boardId`; the board's actions live in the shared store (`packages/model` types). The shape reads from the store to render. This is what lets the Planner and the Lab stay in sync.
- **Legality comes from the engine.** A board shape calls `@c9/engine` to validate a move; it never encodes draft order itself.
- Custom shape typing in tldraw 4: augment `TLGlobalShapePropsMap` in `declare module "tldraw"` and use `TLShape<"type">` (see DraftBoardShapeUtil). Buttons inside a shape need `onPointerDown={stopEventPropagation}`.
- One shape per file in `apps/web/src/lab/shapes/`, named `<Name>ShapeUtil.tsx`, registered in one `shapeUtils` array passed to `<Tldraw>`.
- Declare props with tldraw's validators so saved canvases survive reloads; add a migration when props change.
- Interactive HTML inside a shape (buttons, inputs) must stop pointer events from starting canvas drags.
- Keep text 13px or larger at 100% zoom; boards must stay readable when zoomed out to 50%.

## The shapes we need

| Shape | Props (ids and view state only) |
| --- | --- |
| DraftBoard | `boardId`, `w`, `h` (built in T03: `apps/web/src/lab/shapes/DraftBoardShapeUtil.tsx`, the pattern to copy) |
| ChampionToken | `championId` |
| LineArrow | `lineId` (uses tldraw arrow bindings between two boards) |
| CompCard | `compId` |
| PieceCard | `pieceId` |
| TeamProfileCard | `teamId` |

## Done means

The shape renders, survives a page reload (`persistenceKey`), passes `pnpm typecheck`, and you checked it in the browser (webapp-testing skill) with a screenshot.
