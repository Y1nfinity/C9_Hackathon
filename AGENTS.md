# AGENTS.md

Instructions for every coding agent working in this repo (Junie, Claude, Codex, Air). Humans: see README.md.

## What this is

A drafting tool for League of Legends coaches, built for the Cloud9 x JetBrains hackathon (Category 2), due **Jan 12, 2027, 11:00 am PT**. Two halves:

- **The Lab** (`apps/web/src/lab`): a freeform tldraw canvas: labelled champion tokens, containers that each read as one draft experiment, arrows between them, yellow ink, reusable pieces.
- **The Planner** (`apps/web/src/planner`): turns Lab sketches into series plans and playbooks; live draft mode; post-series review.

Full design: `docs/design.md`.

## Every session

1. **Start:** read `docs/STATUS.md` (decisions, task queue, data facts), then your task's spec in `docs/tasks/`. Work on that one task only.
2. **End:** update `docs/STATUS.md` (task status, new data facts or open questions) and add a `BUILD_LOG.md` entry. Keep STATUS short: replace stale lines rather than appending.

## Hard rules

1. **Never commit GRID data.** The data repo lives next to this one (`../stl-hackathon-2026-grid-starter`, or `STL_DATA_DIR`). No `.zst`, `.jsonl`, `meta/` copies, extracts, databases or per-game rows in git. Only aggregate stats may be committed or shipped. Read `.agents/skills/grid-data` before touching data code. A pre-commit hook enforces this; never bypass it (`--no-verify`).
2. **One shared model.** All plan objects are defined in `packages/model`. Canvas shapes store an object's `id` only, never a copy. Lab and Planner read and write the same store.
3. **Draft rules live in the engine.** Draft order, Fearless and First Selection logic go in `packages/engine`, pure TypeScript with no UI imports. Read `.agents/skills/draft-rules` first. Write the test before the code.
4. **Every number carries its n.** Any stat shown in the UI is an `EvidenceRef` (value, n, patch window). Read `.agents/skills/stat-evidence`.
5. **The coach decides.** No auto-picking, no single "win probability" headline, no chat box or LLM features in the product.
6. **Log every agent session** in `BUILD_LOG.md` (`.agents/skills/build-log`). It is our submission evidence.

## Layout

```
apps/web/            React + Vite + tldraw (Lab, Planner)
packages/model/      shared types
packages/engine/     draft rules (vitest)
pipeline/            Python stats pipeline (uv, pytest)
.agents/skills/      agent skills (source of truth; copied to .claude/skills on install)
docs/design.md       design doc
docs/STATUS.md       current state, decisions, task queue (read first)
docs/tasks/          one spec per task
docs/vendor/         tldraw LLM docs (git-ignored; `pnpm fetch-docs`)
```

## Commands

```bash
pnpm install          # also enables git hooks and syncs skills
pnpm dev              # web app at http://localhost:5173
pnpm test             # engine tests
pnpm typecheck
pnpm build
pnpm check-data       # confirm no licensed data is tracked
pnpm review           # redline antipattern review (pip install it first; see scripts/redline.mjs)
pnpm --filter web bench  # how long the Lab takes to read every container
pnpm import-tags      # rebuild kitTags.json from data/champion_tags.json
pnpm fetch-docs       # download current tldraw docs to docs/vendor/

cd pipeline && uv sync && uv run pytest
```

Run `pnpm typecheck && pnpm test` (and `uv run pytest` for pipeline changes) before saying a task is done.

## Conventions

- TypeScript strict mode. No `any` without a comment saying why.
- No high-severity redline findings (`pnpm review --fail-on high`; CI checks). Read a medium one before dismissing it: `docs/redline-review.md` lists the ones left on purpose.
- No two files in one folder whose names differ only by letter case (`Budget.tsx` and `budget.ts`): Windows resolves the import to the wrong one. `pnpm test` checks this first (`scripts/check-file-names.mjs`).
- Styling: use the tokens at the top of `apps/web/src/styles.css` (space, type, weight, ink, lines) and follow `docs/design.md`. No new literal px values for spacing or font sizes outside canvas shapes.
- Small, focused changes; one feature per task.
- tldraw: we run 4.5.12, but `docs/vendor/tldraw-llms-*.txt` describes the latest release (5.x). Check every API against the types in `node_modules/tldraw`, and don't rely on memory.
- Python: type hints, stream `.zst` files line by line, tests use synthetic fixtures only.
- Before committing: `git diff --cached --name-only`, and never `git add -A` blindly.
