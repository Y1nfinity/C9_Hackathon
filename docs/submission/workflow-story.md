# Bonus: Best AI-Powered Workflow Story (draft)

Short case study for the $1,000 bonus. Post it somewhere with its own URL (a blog post, a LinkedIn post, or this file on GitHub) and add the link to the submission. Edit freely; **[Alex]** marks what only you can say.

---

## Building a coaching tool in a month with agents that forget everything

DraftGraph is a Fearless draft tool for League of Legends coaches: a canvas for exploring drafts, a planner for a whole series, and a live mode for draft day. I built it in WebStorm, PyCharm and DataGrip, with AI agents doing most of the typing. **[Alex: one or two lines on why you built it and your role.]**

### The problem with agents: every session starts from zero

An agent that writes good code in one session has forgotten the project's decisions by the next. So the repo became the memory:

- **`docs/STATUS.md`**: decisions with dates, the task queue, and "data facts agents keep needing" (GRID drops skipped bans; roles aren't in the data; 2026 data is LEC and LCS only). Every session starts by reading it and ends by updating it.
- **One spec per task** in `docs/tasks/`, with "Read first", "Done when" and "Out of scope". After a task, the agent adds an "As built" section, so the next spec is written against what really exists.
- **`AGENTS.md` and skills** for the rules that never change: draft order and Fearless live only in the engine; every number carries its sample size; licensed data never enters git.
- **`BUILD_LOG.md`**: one entry per session: what was asked, what was done, how it was checked, what needed fixing.

### Rules enforced by code, not by asking nicely

The GRID license forbids shipping per-game data. A pre-commit hook and `pnpm check-data` refuse it. When a Windows-only bug appeared (two files whose names differ only by case, `Budget.tsx` and `budget.ts`, so Windows opened the wrong one and the app went blank), the fix included a check that now runs before every test.

### Tests pass; the product is still broken

The most useful lesson: green unit tests said little about whether the product worked. The build log records it again and again:

- Arrows drawn from a draft slot did nothing, with every test passing.
- Adding a saved piece to a container crashed the canvas; typecheck and all unit tests passed.
- The engine marked a plan as "blocked" the moment the coach followed it. Found by testing the playbook engine against what live mode would need, before building live mode on top of it.

So every task that touches the UI ends with an agent driving the built app in a browser (Playwright) and reading its own screenshots. Those checks caught side colours swapped for red-side teams, a table running off its card, and a finished draft still listing picks whose slots had passed.

### Exploring data before writing code

DataGrip came before PyCharm. Querying the raw files in DuckDB showed that GRID's action numbers aren't draft steps (13 games had skipped bans, and every later action shifted), and that the data has no roles at all. Both would have silently corrupted every statistic. The SQL from those sessions lives in `pipeline/sql/`, attached in DataGrip and run by the pipeline, so exploration and production use the same queries.

### What I'd keep

**[Alex: your own takeaways. Suggestions: specs before code; one task per session and per pull request; the agent checks its own work in a browser; human decisions (the freeform Lab redesign, playbooks pointing at the Lab) recorded where the next agent will read them.]**

Repo: https://github.com/Y1nfinity/C9_Hackathon · Session log: `BUILD_LOG.md`
