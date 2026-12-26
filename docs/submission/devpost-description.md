# Devpost text description (draft)

Paste into the submission form and edit. Lines marked **[Alex]** need your own words: judges score how thoroughly JetBrains tools were used, and only you can describe your use of them.

---

## DraftGraph

**Fearless draft prep for League of Legends coaches: sketch freely, commit to a plan, follow it live.**

Fearless turned drafting into a series-long budget. Every champion a team picks is gone for the rest of the series, so coaches prepare trees of "if they do this, we do that" for each game, and improvise late in a series where data is thinnest. Today that work lives in spreadsheets, whiteboards and stream overlays. DraftGraph gives it one home.

### What it does

- **The Lab: a canvas that thinks like a coach.** Drop champion icons anywhere and label them as loosely as you like (ours, theirs, pick, ban, maybe, B1-R5, role, a note). Box a few into a container and the engine reads it as a draft: what's illegal, what the comp brings and lacks, which picks Fearless has already taken, and how often each champion was picked or banned, with the sample size beside every number. Draw an arrow, "if they ban Orianna", and the next container continues the draft from there.
- **The Planner: a whole series.** Set the opponent, Bo1/3/5 and Full or Soft Fearless. Enter each game's real draft; the engine refuses illegal moves and carries Fearless into the next game. Each player's remaining champions are shown in tiers by games played, and the four side and pick-order choices are compared for both teams.
- **Promote: from idea to playbook.** One click turns a Lab container and the arrows below it into the playbook for a game, laid out as a tree with a main line. It reads the Lab live: edit an arrow in either place and both change.
- **Live draft.** A keyboard-only screen for draft day. As bans and picks are typed it shows the current position in the playbook, what's planned next, what just broke and on which action, and when the draft has left the book.
- **Scouting.** A report for each team shows how they draft, player comfort picks, bans by and against them, first-rotation picks and champion pairs. Add champions, pairs or bans to the Lab, make a comfort-pick container, and save notes that appear beside the opponent in the Planner.
- **Honest numbers.** Every statistic shows its sample size and patch window; small samples are greyed out; side results carry a warning. No win probabilities, no suggested picks: the coach decides.

Built on GRID data for LCK, LEC, LTA and LCS (1,697 games). Only aggregate statistics ship; per-game data stays on the developer's machine.

### How we built it with JetBrains tools

- **DataGrip** explored the GRID files in DuckDB first. It found the trap that would have broken every draft stat (GRID drops skipped bans and renumbers the rest), and the pipeline's SQL lives in one folder that runs both in DataGrip and in Python.
- **PyCharm** ran the Python pipeline: draft alignment, role inference (the data has no roles; they're inferred from what players did in the first five minutes), stats bundles, 34 tests.
- **WebStorm** held the web app and the draft engine: 171 engine tests on draft order, Fearless and First Selection, one branch and pull request per task.
- **Junie** planned and built the first freeform Lab.
- **[Alex]** Describe your own workflow in the IDEs: run configurations, Git and PR flow, debugging, reviewing agent changes, anything Junie or Air did that you'd show.

Agents worked from a shared memory in the repo (`docs/STATUS.md`, a spec per task, `AGENTS.md`, skills) and every session is logged in `BUILD_LOG.md`, `.idea` committed.

### Challenges

- The data has no roles, and skipped bans silently shift every draft step. Both had to be reconstructed before any statistic could be trusted.
- Tiny samples. Most player-champion pairs have under five games, so the tool ranks by games played and shows n everywhere rather than pretending to precision.
- A canvas that accepts anything and an engine that's strict about drafts: the Lab never refuses a move, it explains it.

### What's next

Planned next: T11 draft-state readouts (top-tier champions still open, enemy options by role and counterpicks left), then T12 post-series review of which playbook lines held up, with coach-entered grades and notes. T13 read-only series sharing and hero-flow polish are also planned, not built yet. Scrims and solo queue data remain future possibilities.
