# Devpost text description (draft)

Paste into the submission form and edit. **[Alex]** marks what only you can write. Judges score how
thoroughly JetBrains tools were used, so that part has to be in your words and true.

---

## DraftGraph

Draft preparation for League of Legends coaches under Fearless rules.

Try it: https://draftgraph.vercel.app (no sign-in; press "Load the example" for a worked Bo3). Code: https://github.com/Y1nfinity/C9_Hackathon

Fearless means a champion picked in game 1 can't be picked again in the series, so by game 4 of a Bo5 both teams have lost 30 or more champions. Coaches plan the series as a whole: a tree of "if they do this, we do that" for each game, kept in spreadsheets and on whiteboards, and redone between games with little time. DraftGraph puts that work in one place, from the night before to the review afterwards.

### What it does

- **Lab.** A canvas for sketching drafts. Champion icons can go anywhere and take optional labels (ours or theirs; pick, ban or maybe; a slot such as B1; a role; a note). A container drawn around icons is read as a draft: what's illegal, what the comp has and lacks, which champions Fearless has already taken, and how often each was picked or banned, with the number of games beside every figure. An arrow from one container to another is a branch with a trigger, such as "if they ban Orianna".
- **Planner.** One series: opponent, Bo1/3/5, Full or Soft Fearless. Each game's real draft is entered and checked, and its picks are locked for the games after. Beside it: each player's remaining champions by games played, and both teams' records by side and pick order.
- **Playbooks.** Promote a Lab container and the arrows below it become the playbook for a game, drawn as a tree with a main line. The playbook reads the Lab directly, so an edit in either place shows in both.
- **Live draft.** A keyboard-only screen for draft day. As picks and bans are typed it shows where the draft is in the playbook, what's planned next, which branch broke and on which action, and the closest prepared position once the draft leaves the plan. Three counts update with every action: top-tier champions still open, each enemy player's options left in their role, and how many counterpicks the enemy still has.
- **Scouting.** A report on any team: record by side and pick order, first-rotation picks, each player's most-played champions, bans by and against them compared with the league, and pairs they play together. Any champion goes into the Lab in one click.
- **Review and sharing.** After a series, each game is checked against the plan it was played with: which line held, where it broke, which planned moves happened. The coach grades each draft and can carry notes to the opponent's scouting page. A series can be shared read-only by link; the plan is stored in the link, so nothing is uploaded.

No win probabilities and no suggested picks. Figures with fewer than 5 games are greyed out.

Data: GRID series data for LCK, LEC, LTA and LCS (1,697 games). Only aggregate statistics are shipped; per-game data stays on the developer's machine.

### JetBrains tools

- **DataGrip:** explored the GRID files in DuckDB before writing the pipeline. That's where we found that GRID drops skipped bans and renumbers the remaining actions, which would have shifted the draft step in 13 games. The SQL in `pipeline/sql/` runs both in DataGrip and in the Python pipeline.
- **PyCharm:** the Python pipeline (draft alignment, role inference, stats bundles; 34 tests). The data has no role field, so roles are inferred from what each player did in the first five minutes.
- **WebStorm:** the web app and the draft engine (183 engine tests on draft order, Fearless, First Selection, playbooks and live mode; 117 web tests), one branch and pull request per task.
- **Junie:** planned and built the first version of the Lab. **[Alex: add what Junie did in the later sessions you ran, e.g. the kit-tag review or write-up updates.]**
- **[Alex]** Your own workflow in the IDEs: run configurations, Git and PR flow, debugging, reviewing agent changes.

Agents worked from files in the repo (`docs/STATUS.md`, one spec per task, `AGENTS.md`, `.junie/guidelines.md`), and every session is logged in `BUILD_LOG.md`.

### Challenges

- The data has no roles, and skipped bans shift every later draft step. Both had to be rebuilt before any statistic could be trusted.
- Small samples. 2,035 of 2,182 player-champion entries have fewer than 5 games, so champion pools are ranked by games played and every figure shows its sample size.
- The Lab accepts anything, but the draft rules are strict. Instead of blocking a move, a container explains what's wrong with it.

### What's next

Scrim and solo queue data, which is where most of a team's preparation happens, and a shared workspace for a coaching staff instead of share links.
