# DraftGraph

A draft preparation tool for League of Legends coaches playing under Fearless rules. Built for the Cloud9 x JetBrains "Sky's The Limit" Hackathon 2026, Category 2 (LoL Macro Scouting & Draft Management System).

**Demo:** [draftgraph.vercel.app](https://draftgraph.vercel.app) · **Video:** _link after upload_ · Methods and data: [METHODOLOGY.md](METHODOLOGY.md)

Under Fearless, every champion picked in a series is gone for the games after it, so a Bo5 is planned as a whole. DraftGraph has four parts:

- **Lab.** A canvas for sketching drafts. Drop champion icons, label them (ours or theirs, pick, ban or maybe, a slot, a role), and draw a container around a group. The app reads each container as a draft: illegal moves, comp tags, champions already used in the series, and match stats with their sample sizes. An arrow between containers is a branch, such as "if they ban Orianna". Separate boards (one per opponent or idea) sit behind a board menu, with a hands-on tutorial board and the worked example. Zoomed out, the canvas shows only icons and slots; labels come back closer in.
- **Planner.** The series itself: opponent, format, Fearless mode, each game's side and pick order, the real drafts as they happen, and what each player still has available. Each game runs in four steps: side and order, game plan, live draft, review. Select a Lab container and choose "Use for a game" to make it that game's plan, shown as a tree of branches.
- **Live draft.** A keyboard screen for draft day. It tracks the game plan as picks and bans come in and says when a branch breaks, with counts of top-tier champions left, the enemy's remaining options per player, and how many counterpicks they still have. A pressure row marks the open champions the next move hinges on (what the plan rides on, both teams' pools, pairs, the last of a needed tag), and typing a champion previews what it would do before Enter enters it. Any step entered can be changed by clicking it. The draft shows in pick order or by side (blue left, red right, as on a broadcast), whichever the coach prefers.
- **Scouting and review.** A report on any team (sides, comfort picks, bans by and against, pairs), and a review after the series that checks each draft against the plan it was played with. Series can be shared read-only by link.

There are no win probabilities or suggested picks. Every stat shows how many games it comes from.

To try it, open the app and choose "Load the example": Cloud9 against Team Liquid at 1-1 in a Bo3, with game 3 to prepare. "Show me how" opens the tutorial instead.

Work saves in the browser as you go; the header's Back up panel downloads a file that holds everything. The ? menu reopens the tutorial and the hints, and switches between light, dark and the device's theme.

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

## Legal

DraftGraph isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc. Champion names and icons come from Riot's Data Dragon. Match statistics are aggregates of GRID esports data provided for the Cloud9 x JetBrains hackathon; the data itself is not in this repository.

## License

MIT. See [LICENSE](LICENSE). The tldraw SDK, used for the Lab canvas, is a dependency under its own [tldraw license](https://tldraw.dev/community/license), not MIT; a production deploy needs a tldraw license key (see `docs/submission/DEPLOY.md`). `.agents/skills/frontend-design` and `.agents/skills/webapp-testing` are from [anthropics/skills](https://github.com/anthropics/skills) under Apache 2.0 (see their LICENSE.txt files).
