# T03: Lab shared store, DraftBoard shape, champion palette

**Where:** WebStorm · **Agent:** Claude Agent (UI work) · **Status:** todo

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
