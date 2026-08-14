"""Shared SQLite backing store for the pipeline repositories.

One database file per output dir holds every artifact of a run, scoped by a
``run_id``. Repositories share this file; each opens its own connection (safe
under WAL). The list-based ``load``/``save`` Protocols are preserved: ``save``
replaces all rows for the run in a single transaction, ``load`` returns them in
insertion order.
"""

from __future__ import annotations

import sqlite3
import threading
from pathlib import Path

_SCHEMA = """
CREATE TABLE IF NOT EXISTS run (
    id         TEXT PRIMARY KEY,
    dataset_id TEXT NOT NULL,
    label      TEXT,
    stage      TEXT NOT NULL DEFAULT 'setup',
    -- The run points at a configuration; it does not copy it. Editing a
    -- configuration therefore affects the runs already using it, which is
    -- the intended behaviour: there is no versioning to fall back on.
    agent_configuration_id TEXT REFERENCES agent_configuration(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS run_setup (
    run_id        TEXT PRIMARY KEY,
    dataset_id    TEXT NOT NULL,
    ddl           TEXT NOT NULL,
    documentation TEXT,
    sql_dialect   TEXT NOT NULL DEFAULT 'postgres',
    db_host       TEXT,
    db_port       INTEGER,
    db_name       TEXT,
    db_user       TEXT
);

CREATE TABLE IF NOT EXISTS agent_configuration (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT,
    owner_id    TEXT,
    is_default  INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT,
    -- The configuration itself, as JSON. Edits overwrite it in place.
    content     TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sql_query (
    row_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id         TEXT    NOT NULL,
    position       INTEGER NOT NULL,
    item_id        TEXT,               -- stable DetailedSQL.id
    sql            TEXT    NOT NULL,
    dialect        TEXT    NOT NULL,
    description    TEXT    NOT NULL,
    difficulty     TEXT    NOT NULL,
    tables         TEXT    NOT NULL,   -- json array
    query_patterns TEXT    NOT NULL,   -- json array
    status         TEXT    NOT NULL DEFAULT 'pending',
    status_reason  TEXT
);

CREATE TABLE IF NOT EXISTS benchmark_entry (
    row_id         INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id         TEXT    NOT NULL,
    position       INTEGER NOT NULL,
    entry_id       TEXT    NOT NULL,   -- serialized BenchmarkIdentifier
    parent_id      TEXT,               -- serialized BenchmarkIdentifier or null
    dataset_id     TEXT    NOT NULL,
    question       TEXT    NOT NULL,
    difficulty     TEXT    NOT NULL,
    query_patterns TEXT    NOT NULL,   -- json array
    tables         TEXT    NOT NULL,   -- json array
    evidence       TEXT,
    sql            TEXT,
    persona_role   TEXT,
    persona_desc   TEXT,
    status         TEXT    NOT NULL DEFAULT 'pending',
    status_reason  TEXT
);

CREATE TABLE IF NOT EXISTS persona (
    row_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id      TEXT    NOT NULL,
    position    INTEGER NOT NULL,
    role        TEXT    NOT NULL,
    description TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS paraphrase_evaluation (
    row_id          INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id          TEXT    NOT NULL,
    position        INTEGER NOT NULL,
    parent_id       TEXT    NOT NULL,
    child_id        TEXT    NOT NULL,
    method          TEXT    NOT NULL,
    score           REAL    NOT NULL,
    parent_question TEXT,
    child_question  TEXT,
    details         TEXT               -- json object or null
);

CREATE INDEX IF NOT EXISTS idx_sql_query_run   ON sql_query(run_id, position);
CREATE INDEX IF NOT EXISTS idx_entry_run       ON benchmark_entry(run_id, position);
CREATE INDEX IF NOT EXISTS idx_persona_run     ON persona(run_id, position);
CREATE INDEX IF NOT EXISTS idx_eval_run        ON paraphrase_evaluation(run_id, position);
CREATE INDEX IF NOT EXISTS idx_run_updated      ON run(updated_at);
CREATE INDEX IF NOT EXISTS idx_agent_config_updated
    ON agent_configuration(updated_at);
"""

# Columns added after the initial schema shipped. Applied idempotently so a
# database created by an earlier version gains them without a manual migration.
_ADDED_COLUMNS = {
    "sql_query": [("item_id", "TEXT"), ("status_reason", "TEXT")],
    "benchmark_entry": [("status_reason", "TEXT")],
    # Agent configurations used to keep their content in a separate revision
    # table. ALTER TABLE cannot add a NOT NULL column without a default, so
    # these arrive nullable on an existing database and are backfilled below.
    "agent_configuration": [("content", "TEXT")],
    "run": [("agent_configuration_id", "TEXT")],
}

# Ensure a given file's schema is initialised exactly once per process.
_initialised: set[str] = set()
_lock = threading.Lock()


class SQLiteDatabase:
    """Thin wrapper over a SQLite file: connection factory + schema bootstrap."""

    def __init__(self, path: str | Path):
        self.path = str(Path(path))
        self._ensure_schema()

    def connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _ensure_schema(self) -> None:
        with _lock:
            if self.path in _initialised:
                return
            conn = sqlite3.connect(self.path)
            try:
                conn.execute("PRAGMA journal_mode = WAL")
                conn.executescript(_SCHEMA)
                self._apply_added_columns(conn)
                self._drop_agent_versioning(conn)
                conn.commit()
            finally:
                conn.close()
            _initialised.add(self.path)

    @staticmethod
    def _apply_added_columns(conn: sqlite3.Connection) -> None:
        for table, columns in _ADDED_COLUMNS.items():
            existing = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
            for name, decl in columns:
                if name not in existing:
                    conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {decl}")

    @staticmethod
    def _drop_agent_versioning(conn: sqlite3.Connection) -> None:
        """Fold a versioned agent configuration down to its latest revision.

        Databases written before versioning was removed keep the content in
        agent_configuration_revision and the run's copy in
        run_agent_configuration. The newest revision becomes the configuration's
        content and the run keeps only the id it pointed at; the old tables are
        then dropped. A no-op on databases that never had them.
        """
        tables = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
        }
        if "agent_configuration_revision" in tables:
            conn.execute(
                """
                UPDATE agent_configuration SET content = (
                    SELECT r.content FROM agent_configuration_revision r
                    WHERE r.configuration_id = agent_configuration.id
                    ORDER BY r.revision DESC LIMIT 1
                )
                WHERE content IS NULL
                """
            )
        if "run_agent_configuration" in tables:
            conn.execute(
                """
                UPDATE run SET agent_configuration_id = (
                    SELECT rac.configuration_id FROM run_agent_configuration rac
                    WHERE rac.run_id = run.id
                )
                WHERE agent_configuration_id IS NULL
                """
            )
        # A configuration with no revision to fall back on cannot be recovered;
        # dropping it lets bootstrap recreate a working default.
        conn.execute("DELETE FROM agent_configuration WHERE content IS NULL")
        conn.execute("DROP TABLE IF EXISTS run_agent_configuration")
        conn.execute("DROP TABLE IF EXISTS agent_configuration_revision")
