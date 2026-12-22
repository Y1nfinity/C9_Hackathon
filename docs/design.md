# Design

The living design doc is **Draft Tool: Tech Stack & Design**: https://claude.ai/artifact/3dMnZQ3S6uwN9sqLignrnw

Summary for agents (keep in sync when the doc changes):

- **Architecture:** the Lab (tldraw canvas) and the Planner are two views over one shared store of plan objects (`packages/model`). The draft engine (`packages/engine`) reads each Lab experiment and explains it; it doesn't block moves in the Lab. Precomputed aggregate stats bundles supply evidence. The Python pipeline runs offline.
- **Objects:** SeriesPlan, Playbook, Branch, Line, Token, Container, Piece, Board (tidy view), TeamProfile, EvidenceRef.
- **Lab (redesigned Dec 15):** freeform. Champion tokens carry labels; a container reads as one draft experiment; an arrow means "continues from". Position means nothing. See `docs/tasks/T04-lab-cards.md`.
- **Promote:** selecting a container in the Lab and clicking Promote creates a Playbook for one game of a series. The playbook points at that container; its branches (each arrow below it, with its trigger) are read from the Lab each time (`branchesOf`), never copied. The Planner reads it like a chess opening book and holds series-wide Fearless.
- **Planner views:** series overview (Fearless budget, side and pick-order advisor), playbook editor (React Flow tree), live draft mode, post-series review.
- **Out of scope for v1:** multiplayer, accounts, server database, scrim log, chat or LLM features in the product.
