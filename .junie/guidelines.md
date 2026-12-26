# Junie guidelines for DraftGraph

Read `AGENTS.md` at the repo root before any task and follow it; it is the full rulebook. Then read
`docs/STATUS.md` (decisions and the task queue) and the task's spec in `docs/tasks/`.

The rules that must never be broken:

- **Licensed data.** Never commit or publish GRID data or anything built from per-game rows
  (`.zst`, `.jsonl`, Parquet, CSV extracts, DuckDB files). Only aggregate stats ship. Run
  `pnpm check-data` before committing.
- **The coach decides.** No win probabilities, no automatic picks. Every number shows its sample size.
- **Draft rules live only in `packages/engine`.** The web app asks the engine.
- **Styling** uses the tokens at the top of `apps/web/src/styles.css`; see `docs/design.md`.
- **No two files in one folder whose names differ only by case** (Windows breaks).

Before finishing a task: `pnpm typecheck`, `pnpm test`, `pnpm review --fail-on high`, and add an
entry to `BUILD_LOG.md` with `Agent: Junie (<IDE>)`.
