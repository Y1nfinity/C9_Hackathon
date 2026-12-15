# Design

The living design doc is **Draft Tool: Tech Stack & Design**: https://claude.ai/artifact/3dMnZQ3S6uwN9sqLignrnw

Summary for agents (keep in sync when the doc changes):

- **Architecture:** the Lab (tldraw canvas) and the Planner are two views over one shared store of plan objects (`packages/model`). The draft engine (`packages/engine`) checks every move. Precomputed aggregate stats bundles supply evidence. The Python pipeline runs offline.
- **Objects:** SeriesPlan, Playbook, Branch, Line, Piece, Comp, Board, TeamProfile, EvidenceRef.
- **Promote:** selecting connected boards and lines in the Lab and clicking Promote creates a Playbook; each Line becomes a Branch with its trigger.
- **Planner views:** series overview (Fearless budget, side and pick-order advisor), playbook editor (React Flow tree), live draft mode, post-series review.
- **Out of scope for v1:** multiplayer, accounts, server database, scrim log, chat or LLM features in the product.
