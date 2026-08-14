"""SQLite-backed PersonaRepository."""

from __future__ import annotations

from pairs.domain.models import Persona
from pairs.persistence.sqlite._base import SQLiteRepositoryBase


class SQLitePersonaRepository(SQLiteRepositoryBase):
    """Stores Persona rows for a run. Same load/save contract as the JSON one."""

    _table = "persona"

    def load(self) -> list[Persona]:
        conn = self._db.connect()
        try:
            rows = conn.execute(
                "SELECT role, description FROM persona WHERE run_id = ? ORDER BY position",
                (self._run_id,),
            ).fetchall()
        finally:
            conn.close()
        return [Persona(role=r["role"], description=r["description"]) for r in rows]

    def save(self, personas: list[Persona]) -> None:
        conn = self._db.connect()
        try:
            with conn:
                self._clear(conn)
                conn.executemany(
                    "INSERT INTO persona (run_id, position, role, description) VALUES (?, ?, ?, ?)",
                    [
                        (self._run_id, pos, p.role, p.description)
                        for pos, p in enumerate(personas)
                    ],
                )
        finally:
            conn.close()
