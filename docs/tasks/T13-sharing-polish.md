# T13: Sharing and polish

**Where:** WebStorm · **Agent:** Claude Agent or Junie · **Status:** todo · **Due:** Jan 8 · **Cut first if late**

## Goal
Let a coach hand tonight's plan to the rest of the staff without touching their data, and smooth the rough edges in the hero flow.

## Build
1. **Share a series, read-only.** "Share" on a series packs the series, its playbooks and the containers they read into a file (and, when small enough, a link with the data in the URL fragment, compressed, so nothing goes to a server). Opening it shows a read-only view: series, budget, advisor, playbook trees and scouting notes, with "Copy into my workspace" as an explicit choice. Never merges into the viewer's data without asking.
2. **Undo for arrows:** trigger and note changes join the Lab's undo, like labels already do.
3. **Closest positions:** from live mode, open the playbook tree with that position selected and highlighted.
4. **Series locks in the Lab:** a container whose teams match a series can read with that series' locks for a chosen game ("Read as game 3"), so the Lab and the Planner agree.
5. **First-use guide:** five short hints on first open of each view (dismissable, remembered), pointing at the keys and at Promote.

## Done when
- [ ] Share round trip in two browser profiles: the viewer's own data is untouched until they copy
- [ ] Undo and redo of an arrow trigger; the closest position highlighted; a Lab reading with series locks
- [ ] All checks pass; `BUILD_LOG.md` and `docs/STATUS.md` updated

## Out of scope
- Accounts, a server, real-time collaboration.
