# C9_Hackathon

Draft management and macro scouting platform for League of Legends coaches.
Built for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026 (Category 2: LoL Macro Scouting & Draft Management System).

- **The Lab:** an infinite canvas for exploring drafts: loose champion icons, containers that read as draft experiments, and "if they ban X" branches.
- **The Planner:** turns those sketches into series plans and playbooks for Fearless series, then follows them live.

## Status

Scaffold in place. Design: [docs/design.md](docs/design.md).

## Setup

Requirements: Node 22+, pnpm 10 (`corepack enable`), Python 3.12+ with [uv](https://docs.astral.sh/uv/).

```bash
pnpm install        # installs, enables the data-safety git hook, syncs agent skills
pnpm dev            # http://localhost:5173
pnpm test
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
