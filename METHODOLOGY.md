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
- Processing: _how drafts and results are extracted; which games count (`session_valid`)._
- Stats: _list with definitions; see `.agents/skills/stat-evidence`._
- Small samples: beta-binomial shrinkage toward the league average; low-evidence flag under n = 5.
- Data handling: data stays on the local machine; only aggregate stats are shipped.

## How we built it

_JetBrains IDEs and agents used, and what each did. Summarize from BUILD_LOG.md._

## Limitations

_What the data can't tell us, and where the tool's numbers should not be trusted._
