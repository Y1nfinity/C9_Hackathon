"""Stats pipeline: ingest GRID series data, compute aggregate stats, export JSON bundles.

Licensed data rules (see .agents/skills/grid-data): read the data from the local clone
at STL_DATA_DIR, write intermediates to data/derived/ (git-ignored), and export only
aggregate stats. Never copy raw events, per-game rows or meta/ tables into the repo.
"""
