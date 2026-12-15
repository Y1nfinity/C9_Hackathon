# T03: Lab shared store, DraftBoard shape, champion palette

**Where:** WebStorm · **Agent:** Claude Agent (UI work) · **Status:** done (Dec 14)

## Goal
The first thing that looks like the product: a draft board on the canvas you can fill by clicking champions, with illegal moves explained.

## Read first
- Skills: `tldraw-shape`, `draft-rules`, `frontend-design`, `webapp-testing`
- Docs: `docs/vendor/tldraw-llms-*.txt` (run `pnpm fetch-docs` first)
- Code: `packages/engine/src/draft.ts` (`applyAction` returns errors to show), `packages/model`

## Build
1. **Store** (`apps/web/src/store/`): Zustand store holding boards, lines, pieces, comps, playbooks, series plans by id, persisted to IndexedDB (Dexie). Actions go through `applyAction`; store errors for the UI.
2. **Champion data:** Riot Data Dragon champion list and square icons for the latest version, cached locally. Map GRID champion names to Data Dragon ids (watch Wukong = MonkeyKing, Renata Glasc, Nunu & Willump, K'Sante).
3. **DraftBoard shape** (`apps/web/src/lab/shapes/DraftBoardShapeUtil.tsx`): props hold only `boardId`, `w`, `h`. Shows 10 ban and 10 pick slots in draft order with B1-R5 labels, side colours, the next step highlighted, Fearless-locked champions greyed out.
4. **Palette:** a panel with search; click a champion to apply it to the selected board's next step. Illegal moves show the engine's message.
5. Toolbar button "New board" asking for our side and our drafter.

## Done when
- [ ] Board survives reload; two boards on the canvas stay independent
- [ ] Playwright screenshot of a half-filled board (webapp-testing skill)
- [ ] `pnpm typecheck && pnpm test` pass
- [ ] `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Lines, comps, pieces (T04). Stats on hover (after T02).

## As built

- **Engine:** `undoLast`, `clearBoard` (`board.ts`); tag merging and editing (`tags.ts`: `tagDefinitions`, `resolveTags`, `renameTag`, `setTagHidden`, `createTag`, `deleteTag`, `setChampionTag`). 74 engine tests.
- **Model:** `TagDef`, `TagSource`, `TagEdits`. `ChampionId` is the display name ("K'Sante"), matching GRID and the bundles; Data Dragon ids are only for icons.
- **Store** (`apps/web/src/store/draftStore.ts`): Zustand persisted to IndexedDB via `idb-keyval` (simpler than Dexie for a key-value store). Boards by id, selected board, the coach's tag edits, league choice. Every move goes through `applyAction`; errors and warnings show on the board.
- **Champions** (`src/data/champions.ts`): Data Dragon loaded at runtime, matched to GRID names by a normalised key. Offline, the palette falls back to names from the bundles.
- **DraftBoard shape:** props `boardId`, `w`, `h`. Ban and pick slots by drafter, B1-R5 labels, side colours, gold outline on the next step, Fearless locks listed, Skip ban / Undo / Clear.
- **Palette:** league stats picker, search, role filter (>= 15% of a champion's picks), tag filter, presence with n, taken and locked champions crossed out.
- **Tag manager** ("Edit tags" mode): per-champion checkboxes (defaults marked), rename / hide / show built-in tags, create and delete custom tags, reset.
- **Checked in a browser:** create two boards, fill 10 steps including a skipped ban, edit tags, reload: boards and moves persist and stay independent.
- **Not in T03:** filling slots out of order (sketch mode, T04); stats on hover; the curated kit tag list (T03a); deleting a board's store entry when its shape is deleted (harmless orphan for now).
