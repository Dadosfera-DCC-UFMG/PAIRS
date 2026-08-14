import logging
import threading
from typing import Any, Mapping, Iterable
from contextlib import contextmanager

import psycopg
from psycopg.pq import TransactionStatus
from psycopg.rows import dict_row

from benchmark_generator.persistence.db.database_connection import DatabaseConnection


class QueryExecutionError(RuntimeError):
    """A statement failed on the server.

    Carries the database's own message separately from the SQLSTATE, so a UI
    can lead with the short reason and keep the full text for a details view.
    """

    def __init__(
        self,
        message: str,
        *,
        sqlstate: str | None = None,
        detail: str | None = None,
        hint: str | None = None,
        position: str | None = None,
    ):
        super().__init__(message)
        self.message = message
        self.sqlstate = sqlstate
        self.detail = detail
        self.hint = hint
        self.position = position

    @property
    def summary(self) -> str:
        """First line only — what the error is, without the surrounding noise."""
        return self.message.strip().splitlines()[0] if self.message.strip() else "Erro no banco"

    def as_dict(self) -> dict[str, Any]:
        return {
            "message": self.message,
            "sqlstate": self.sqlstate,
            "detail": self.detail,
            "hint": self.hint,
            "position": self.position,
        }


class PostgresConnection(DatabaseConnection):
    """Postgres access with a failed statement never poisoning the session.

    Postgres aborts the whole transaction when any statement fails, and every
    later statement is then rejected with "current transaction is aborted"
    until the transaction is closed. Callers used to be responsible for the
    rollback, so a single bad query left the connection unusable for the rest
    of the session. That recovery now lives here, where no caller can skip it.

    A run's connection is shared: background generation jobs run on their own
    threads against the same ``RunContext`` the request handlers use. Statements
    are therefore serialised, so a statement and its recovery are atomic — a
    failure on the job thread cannot surface as "transaction is aborted" on a
    request thread that had already checked the connection was healthy.
    """

    def __init__(
        self,
        *,
        host: str,
        port: int,
        database: str,
        user: str,
        password: str,
    ):
        self._dsn = (
            f"host={host} "
            f"port={port} "
            f"dbname={database} "
            f"user={user} "
            f"password={password}"
        )
        self._conn: psycopg.Connection | None = None
        # Reentrant: rollback() and commit() take it too, and are also reached
        # from inside a section that already holds it.
        self._lock = threading.RLock()
        self.logger = logging.getLogger("PostgresConnection")

    def connect(self) -> None:
        with self._lock:
            if self._conn is None or self._conn.closed:
                self._conn = psycopg.connect(
                    self._dsn,
                    row_factory=dict_row
                )
                self.logger.info("Connected to PostgreSQL database: %s", self._conn)

    def close(self) -> None:
        with self._lock:
            if self._conn is not None:
                self._conn.close()
                self._conn = None

    def _require(self) -> psycopg.Connection:
        if self._conn is None:
            raise QueryExecutionError("Conexão com o banco não inicializada.")
        # A dropped server connection is recoverable: reconnecting here keeps
        # a long-lived run alive across an idle timeout or a server restart.
        if self._conn.closed:
            self.logger.info("Connection was closed by the server; reconnecting.")
            self._conn = None
            self.connect()
        return self._conn  # type: ignore[return-value]

    def _discard_aborted_transaction(self, conn: psycopg.Connection) -> None:
        """Clear a transaction left in the aborted state by an earlier failure."""
        try:
            if conn.info.transaction_status == TransactionStatus.INERROR:
                conn.rollback()
        except psycopg.Error as exc:
            # The rollback itself can only fail if the connection is gone, in
            # which case dropping it lets the next call reconnect cleanly.
            self.logger.warning("Rollback failed, dropping connection: %s", exc)
            self.close()

    @contextmanager
    def _guarded_cursor(self):
        # Held across the statement and its recovery, so no other thread can
        # observe — or add to — a transaction this one has just aborted.
        with self._lock:
            yield from self._guarded_cursor_locked()

    def _guarded_cursor_locked(self):
        conn = self._require()
        # A previous statement may have left the session aborted without the
        # caller noticing; clear it before adding another statement to it.
        self._discard_aborted_transaction(conn)
        try:
            with conn.cursor() as cur:
                yield cur
        except BaseException as exc:
            if self._conn is not None:
                self._discard_aborted_transaction(self._conn)
            if isinstance(exc, psycopg.Error):
                raise _as_query_error(exc) from exc
            raise

    def execute(
        self,
        query: str,
        params: Mapping[str, Any] | None = None
    ) -> None:
        with self._guarded_cursor() as cur:
            cur.execute(query, params)

    def fetch_one(
        self,
        query: str,
        params: Mapping[str, Any] | None = None
    ) -> Mapping[str, Any] | None:
        with self._guarded_cursor() as cur:
            cur.execute(query, params)
            return cur.fetchone()

    def fetch_all(
        self,
        query: str,
        params: Mapping[str, Any] | None = None
    ) -> Iterable[Mapping[str, Any]]:
        with self._guarded_cursor() as cur:
            cur.execute(query, params)
            return cur.fetchall()

    @contextmanager
    def statement_timeout(self, milliseconds: int):
        """Cap how long statements inside the block may run.

        Curators paste arbitrary SQL into the preview, and one accidental cross
        join would otherwise run until the server gave up — while holding this
        connection's lock, which every generation job needs too. The lock is
        held for the whole block so a concurrent thread can neither slip a
        statement in under this timeout nor observe the setting mid-change.
        """
        with self._lock:
            self.execute(f"SET statement_timeout = {int(milliseconds)}")
            try:
                yield self
            finally:
                self.execute("SET statement_timeout = DEFAULT")

    @contextmanager
    def transaction(self):
        # The lock spans the whole transaction: interleaving another thread's
        # statements into it would put them in a transaction they never asked
        # for, and roll them back with it on failure.
        with self._lock:
            conn = self._require()
            try:
                yield self
                conn.commit()
            except Exception:
                self.rollback()
                raise

    def rollback(self) -> None:
        with self._lock:
            if self._conn is None or self._conn.closed:
                return
            try:
                self._conn.rollback()
            except psycopg.Error as exc:
                self.logger.warning("Rollback failed, dropping connection: %s", exc)
                self.close()

    def commit(self) -> None:
        with self._lock:
            self._require().commit()


def _as_query_error(exc: psycopg.Error) -> QueryExecutionError:
    """Split a psycopg error into the parts a UI wants to show separately."""
    diag = getattr(exc, "diag", None)
    message = getattr(diag, "message_primary", None) or str(exc)
    return QueryExecutionError(
        message,
        sqlstate=getattr(diag, "sqlstate", None),
        detail=getattr(diag, "message_detail", None),
        hint=getattr(diag, "message_hint", None),
        position=getattr(diag, "statement_position", None),
    )
