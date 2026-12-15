# T01: Engine `matchBranch`

**Where:** WebStorm · **Agent:** Junie (tests first) · **Status:** done (Dec 14)

## Goal
Given a playbook and the draft so far, say which branch is live and which branches' conditions have broken. Live draft mode (T07) and the playbook editor (T06) both depend on this.

## Read first
- Skills: `draft-rules`
- Code: `packages/model/src/index.ts` (`Playbook`, `Branch`, `Trigger`), `packages/engine/src/draft.ts` (style to match: pure functions, result objects, no throwing for expected cases)

## Build
1. Tests first in `packages/engine/src/branch.test.ts`, then `branch.ts`, exported from `index.ts`.
2. `evaluateTrigger(trigger, actions, ourDrafter)` returns `"met" | "broken" | "pending"`:
   - `always` is met.
   - `banned X` / `picked X` (optional `by` drafter): met once it happens; broken once X is used any other way (picked instead of banned, or by the other drafter); otherwise pending.
   - `open-at X, step N`: met if X is still unused when step N is reached; broken if X was used before step N.
3. `matchBranch(playbook, actions, ourDrafter)` returns `{ live: Branch[]; broken: Branch[]; pending: Branch[] }`. A branch is live only if its own trigger and all its ancestors' triggers are met. Ancestors come from `parentId`.
4. A branch whose `response` asks for a champion that is now used or Fearless-locked is flagged (add `blockedResponse: Branch[]`).

## Done when
- [ ] Tests cover each trigger kind in all three states, a three-level tree, and a blocked response
- [ ] `pnpm typecheck && pnpm test` pass
- [ ] `BUILD_LOG.md` entry and `docs/STATUS.md` updated

## Out of scope
- Any UI. Scoring branches with stats.

## As built

- `evaluateTrigger(trigger, board)` and `matchBranch(playbook, board)` in `packages/engine/src/branch.ts`; 27 tests in `branch.test.ts`.
- Takes the board (actions, `ourDrafter`, `lockedOut`) instead of separate arguments, so Fearless locks count.
- **Model change:** `Trigger.by` is now `Party` (`"us" | "them"`), not `Drafter`, so a playbook survives a change of pick order between games.
- Extras beyond the spec: `current` (deepest live branches) for live mode, and `invalid` (missing parent or cycle).
- `banned`/`picked` also break when the named team has no steps of that type left; `picked` breaks when Fearless locks the champion for that team (for both teams if none is named).
