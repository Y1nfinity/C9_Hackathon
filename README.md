# DraftGraph

Fearless draft prep for League of Legends coaches: sketch freely, commit to a plan, follow it live.
Built for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026 (Category 2: LoL Macro Scouting & Draft Management System). Repo name: `C9_Hackathon`.

**Demo:** _link after deploy_ · **Video:** _link after upload_ · How it works and where the numbers come from: [METHODOLOGY.md](METHODOLOGY.md)

- **Lab:** an infinite canvas. Throw champion icons anywhere, label them as loosely as you like, box a few into a container and the engine reads it as a draft: problems, comp, Fearless conflicts, match data with sample sizes. Arrows say "continue from here if they ban Orianna".
- **Planner:** a series with Full or Soft Fearless. Enter each game's draft and Fearless carries into the next; see each player's remaining champions and how the side and pick-order choices have gone for both teams.
- **Promote:** turn a Lab container and the arrows below it into the playbook for a game, read like an opening book with a main line.
- **Live draft:** a keyboard-only screen that follows the playbook as bans and picks come in: where you are, what's next, what just broke.
- **Scouting:** a report for each team with its draft habits, player comfort picks, bans, first-rotation picks and pairs. Add champions, pairs or bans to the Lab, make a comfort-pick container, and keep team notes that also appear in the Planner.

First visit: choose "Load the example" for Cloud9 vs Team Liquid, 1-1 in a Bo3, with game 3 to prepare.

The coach makes every call: no win probabilities, no suggested picks. Every number carries its sample size and patch window.

**Planned, not built yet:** T11 draft-state readouts (open top-tier champions, enemy options by role and counterpicks left); T12 post-series review against the playbook; and T13 read-only series sharing and workflow polish.

## Setup

Requirements: Node 22+, pnpm 10 (`corepack enable`), Python 3.12+ with [uv](https://docs.astral.sh/uv/).

```bash
pnpm install        # installs, enables the data-safety git hook, syncs agent skills
pnpm dev            # http://localhost:5173
pnpm test           # also checks file names that differ only by case
pnpm build          # static site in apps/web/dist (deploy: docs/submission/DEPLOY.md)
pnpm fetch-docs     # current tldraw docs for coding agents (docs/vendor/)

cd pipeline
uv sync
uv run pytest
```

### Data

The GRID hackathon data is licensed and is **not** in this repo. Clone `stl-hackathon-2026-grid-starter` next to this folder:

```
parent/
├── C9_Hackathon/
└── stl-hackathon-2026-grid-starter/
```

Or set `STL_DATA_DIR` to its path. Only aggregate statistics derived from it are committed or shipped.

## Working with AI agents

Agent instructions: [AGENTS.md](AGENTS.md). Skills: [.agents/skills](.agents/skills). Session log: [BUILD_LOG.md](BUILD_LOG.md).

## License

MIT. See [LICENSE](LICENSE). `.agents/skills/frontend-design` and `.agents/skills/webapp-testing` are from [anthropics/skills](https://github.com/anthropics/skills) under Apache 2.0 (see their LICENSE.txt files).
