# Bonus: Best AI-Powered Workflow Story (draft)

Short case study for the $1,000 bonus. Post it with its own URL (this file on GitHub works) and add the link to the submission. It is judged on how clearly it shows the use of JetBrains IDEs, Junie or Air, so the **[Alex]** parts matter most: they are the first-hand account.

---

## How DraftGraph was built with JetBrains IDEs, Junie and coding agents

DraftGraph is a Fearless draft tool for League of Legends coaches: a canvas for sketching drafts, a planner for a whole series, a live draft screen, scouting reports and a post-series review. It was built in about a month, mostly by AI agents working one task at a time, with me deciding what to build and checking the results. **[Alex: one or two lines on why you built it.]**

### Which tool did what

| Tool | Used for |
| --- | --- |
| DataGrip | Exploring the GRID files in DuckDB before any pipeline code existed. The SQL views written there (`pipeline/sql/`) are the same ones the pipeline runs. |
| PyCharm | The Python pipeline: aligning draft actions, inferring roles, building the stats bundles, 34 tests. |
| WebStorm | The web app and the draft engine, Git, one branch and pull request per task. |
| Junie | The first version of the Lab canvas (its plan is in `docs/archive/`). **[Alex: the later Junie sessions, with what you asked and what it changed.]** |

**[Alex: two or three screenshots or a short clip: a Junie session in WebStorm, a DataGrip query, the run configurations you used.]**

### What DataGrip caught

Querying the raw files showed two problems before they reached any statistic. GRID drops skipped bans and renumbers the remaining actions, so in 13 games every action after a skipped ban had the wrong draft step. And the data has no role field. Both were fixed in the pipeline (draft steps re-aligned to the tournament order, roles inferred from the first five minutes), and both are documented in `METHODOLOGY.md`.

### Keeping agents consistent between sessions

An agent starts each session with no memory of the last one, so the project's decisions live in the repo:

- `docs/STATUS.md`: dated decisions, the task queue, and data facts that agents kept needing.
- One spec per task in `docs/tasks/`, with "Done when" and "Out of scope". When a task finishes, the agent adds an "As built" section, so the next spec is written against what exists.
- `AGENTS.md` for the rules that never change (draft rules only in the engine, every number shows its sample size, licensed data never enters git). Junie reads the same rules through `.junie/guidelines.md`.
- `BUILD_LOG.md`: one entry per session, including what had to be fixed by hand.

### Checks that run without anyone asking

- A pre-commit hook and `pnpm check-data` refuse the licensed data file types.
- `pnpm test` first refuses file names that differ only by letter case. This came from a real bug: `Budget.tsx` and `budget.ts` in one folder made Windows load the wrong file and the app showed a blank page.
- [redline](https://github.com/Kevin-Liu-01/redline), a linter for problems common in AI-written code, runs in CI at high severity. Its first full review found the data check reporting "no data" when git itself had failed, and a loop that made the Lab re-read 17 times slower on a large canvas (40 ms down to 2.3 ms after the fix).

### Unit tests weren't enough

Several bugs passed every unit test and typecheck: arrows that did nothing, a crash when adding a saved piece, a plan marked "blocked" the moment it was followed, and a review that judged a draft against a playbook edited after the game. Each was found by driving the built app in a browser (Playwright scripts that also save screenshots for review) or by testing the engine against what the next feature needed. By the end there were 115 browser checks.

### What I'd keep

**[Alex: your own takeaways. Possible ones: specs before code; one task per session and per pull request; agents check their own work in a browser; decisions written where the next agent will read them.]**

Repo: https://github.com/Y1nfinity/C9_Hackathon · Session log: `BUILD_LOG.md`
