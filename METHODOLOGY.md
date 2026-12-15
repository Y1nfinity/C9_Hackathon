# Methodology

Draft for the hackathon's required methodology write-up. Fill in as the build progresses.

## Problem

Fearless draft turned League of Legends drafting into a series-long resource problem. Coaches prepare scenario trees for each game and improvise late in series, where data is thinnest.

## Approach

- **Lab:** an infinite canvas for exploring draft scenarios.
- **Planner:** turns those scenarios into series plans and playbooks, then follows them live.
- The coach makes every decision. The tool shows options with evidence.

## Data

- Source: GRID series data provided for the hackathon (LCK, LEC, LTA, LCS; 2025-2026).
- Which games count: valid, finished game sessions only (`session_valid`, `finished`): 1,697 of 1,741.
- Drafts: each game's final full state lists its picks and bans. GRID drops skipped bans and renumbers the rest, so each action's real draft step is recovered by aligning the actions to the tournament draft order (13 games had skipped bans; 2 feeds recorded actions out of order and are placed per team). The first drafter is the team that makes the first pick, which under 2026 First Selection is not always blue side (first pick was on red in 239 of 1,697 games).
- Roles: the data has no role field, so roles are inferred per game. Jungle: most neutral-monster kills. Support: holds a support item. Mid: most early-game time on the map diagonal. Bot: shares the support's side lane in minutes 1-5. Top: the remaining player. Each player's main role is the role inferred most often. On a 73-game sample, per-game roles matched main roles 100% (jungle, support), 99% (mid) and 95% (top, bot).
- Windows: team stats use the last 3 patches the team played, widened to at least 10 games; league stats use each league's last 3 patches, widened to at least 60 games.
- Stats: presence, pick and ban rates (by side), win rates (overall and per pick slot B1-R5), first-rotation picks, player champion pools, bans by and against a team. Definitions: `.agents/skills/stat-evidence`.
- Champion tags (per league window): contested (picked or banned in half the games), blind (half its picks in the first three picks), late (three quarters of its picks in the last four), flex (two or more roles with a real share; top+bot needs more because role inference mixes those two about 5% of the time). Thresholds were set from the observed distributions.
- Small samples: every number carries its n; win rates also get a beta-binomial shrunk value toward 50% (weight of 10 games); n under 5 is flagged as low evidence.
- Shared SQL: the same view and stat queries (`pipeline/sql/`) run in DataGrip for exploration and in the Python pipeline for the bundles.
- Data handling: data stays on the local machine; only aggregate stats are shipped.

## How we built it

_JetBrains IDEs and agents used, and what each did. Summarize from BUILD_LOG.md._

## Limitations

_What the data can't tell us, and where the tool's numbers should not be trusted._
