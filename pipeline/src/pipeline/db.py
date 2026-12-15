"""DuckDB connection with the shared views from pipeline/sql/views.sql."""

from __future__ import annotations

from pathlib import Path

import duckdb

from pipeline.config import DATA_DIR, DERIVED_DIR

SQL_DIR = Path(__file__).resolve().parents[2] / "sql"


def connect(data_dir: Path = DATA_DIR, derived_dir: Path = DERIVED_DIR) -> duckdb.DuckDBPyConnection:
    """In-memory DuckDB with the GRID files and local extracts available as views."""
    con = duckdb.connect()
    con.execute("SET VARIABLE data_dir = ?", [Path(data_dir).as_posix()])
    con.execute("SET VARIABLE derived_dir = ?", [Path(derived_dir).as_posix()])
    con.execute((SQL_DIR / "views.sql").read_text(encoding="utf-8"))
    return con


def read_sql(name: str) -> str:
    """Text of pipeline/sql/<name>.sql, e.g. read_sql("stats/league_champions")."""
    return (SQL_DIR / f"{name}.sql").read_text(encoding="utf-8")
