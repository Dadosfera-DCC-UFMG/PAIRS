"""The failed-statement harness in PostgresConnection.

Postgres aborts the entire transaction when a statement fails and rejects
every later statement with "current transaction is aborted" until the
transaction is closed. These tests drive a stand-in that reproduces that
state machine, so the recovery is covered without needing a live server.
"""

from __future__ import annotations

import threading

import pytest
import psycopg
from psycopg.pq import TransactionStatus

from benchmark_generator.persistence.db.postgres_connection import (
    PostgresConnection,
    QueryExecutionError,
)


class FakeDiag:
    def __init__(self, message_primary, sqlstate):
        self.message_primary = message_primary
        self.sqlstate = sqlstate
        self.message_detail = None
        self.message_hint = None
        self.statement_position = None


class FakeError(psycopg.Error):
    # psycopg.Error.diag is a read-only property, so the stand-in shadows it
    # with its own property rather than assigning in __init__.
    def __init__(self, message, sqlstate="42P01"):
        super().__init__(message)
        self._diag = FakeDiag(message, sqlstate)

    @property
    def diag(self):  # type: ignore[override]
        return self._diag


class FakeCursor:
    def __init__(self, conn):
        self._conn = conn

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False

    def execute(self, query, params=None):
        self._conn.executed.append(query)
        if self._conn.status == TransactionStatus.INERROR:
            raise FakeError(
                "current transaction is aborted, commands ignored until end of "
                "transaction block",
                sqlstate="25P02",
            )
        if "boom" in query:
            self._conn.status = TransactionStatus.INERROR
            raise FakeError('relation "boom" does not exist')
        self._conn.status = TransactionStatus.INTRANS

    def fetchall(self):
        return [{"a": 1}]

    def fetchone(self):
        return {"a": 1}


class FakeInfo:
    def __init__(self, conn):
        self._conn = conn

    @property
    def transaction_status(self):
        return self._conn.status


class FakeConnection:
    def __init__(self):
        self.status = TransactionStatus.IDLE
        self.closed = False
        self.executed: list[str] = []
        self.rollbacks = 0
        self.info = FakeInfo(self)

    def cursor(self):
        return FakeCursor(self)

    def rollback(self):
        self.rollbacks += 1
        self.status = TransactionStatus.IDLE

    def commit(self):
        self.status = TransactionStatus.IDLE

    def close(self):
        self.closed = True


@pytest.fixture
def connection():
    db = PostgresConnection(
        host="h", port=1, database="d", user="u", password="p"
    )
    db._conn = FakeConnection()
    return db


def test_failed_query_does_not_poison_the_session(connection):
    """The regression: one bad query used to break every query after it."""
    with pytest.raises(QueryExecutionError):
        connection.fetch_all("SELECT * FROM boom")

    assert connection.fetch_all("SELECT 1") == [{"a": 1}]
    assert connection.fetch_one("SELECT 1") == {"a": 1}


def test_recovers_repeatedly(connection):
    for _ in range(3):
        with pytest.raises(QueryExecutionError):
            connection.fetch_all("SELECT * FROM boom")
        assert connection.fetch_all("SELECT 1") == [{"a": 1}]


def test_clears_an_already_aborted_transaction_before_running(connection):
    """Recovery does not depend on this connection being the one that failed."""
    connection._conn.status = TransactionStatus.INERROR

    assert connection.fetch_all("SELECT 1") == [{"a": 1}]
    assert connection._conn.rollbacks == 1


def test_error_carries_the_database_message_and_sqlstate(connection):
    with pytest.raises(QueryExecutionError) as excinfo:
        connection.execute("SELECT * FROM boom")

    error = excinfo.value
    assert error.summary == 'relation "boom" does not exist'
    assert error.sqlstate == "42P01"
    assert error.as_dict()["message"] == 'relation "boom" does not exist'


def test_execute_is_guarded_too(connection):
    with pytest.raises(QueryExecutionError):
        connection.execute("SELECT * FROM boom")

    connection.execute("SELECT 1")


def test_rollback_is_a_noop_on_a_closed_connection(connection):
    connection._conn.closed = True

    connection.rollback()  # must not raise


def test_uninitialised_connection_reports_clearly():
    db = PostgresConnection(host="h", port=1, database="d", user="u", password="p")

    with pytest.raises(QueryExecutionError, match="não inicializada"):
        db.fetch_all("SELECT 1")


def test_a_failing_thread_does_not_abort_another_threads_query(connection):
    """Generation jobs share the run's connection with the request handlers.

    A job thread failing repeatedly used to leave the transaction aborted in
    the window between another thread's health check and its own statement,
    surfacing as "current transaction is aborted" on a request that had done
    nothing wrong. Statements are serialised, so that window is closed.
    """
    stop = threading.Event()
    aborted: list[str] = []

    def failing_thread():
        while not stop.is_set():
            try:
                connection.fetch_all("SELECT * FROM boom")
            except QueryExecutionError:
                pass

    def querying_thread():
        for _ in range(200):
            try:
                assert connection.fetch_all("SELECT 1") == [{"a": 1}]
            except QueryExecutionError as exc:
                if "aborted" in str(exc):
                    aborted.append(str(exc))

    failing = [threading.Thread(target=failing_thread) for _ in range(2)]
    querying = [threading.Thread(target=querying_thread) for _ in range(4)]
    for thread in failing:
        thread.start()
    for thread in querying:
        thread.start()
    for thread in querying:
        thread.join()
    stop.set()
    for thread in failing:
        thread.join()

    assert aborted == []
