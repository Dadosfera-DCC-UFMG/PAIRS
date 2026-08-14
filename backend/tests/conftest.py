"""Shared fixtures for the test suite.

No test here talks to a real LLM or a real Postgres database: LLM-backed
generators are Mocks/fakes injected directly, and the target database is a
FakeConnection. This keeps the suite fast and deterministic while still
exercising the real domain/service/persistence/API code paths.
"""

from __future__ import annotations

from contextlib import contextmanager
from unittest.mock import MagicMock

import pytest

from benchmark_generator.domain.benchmark_manager import BenchmarkManager
from benchmark_generator.domain.models import ValidationResult, ValidationStatus
from benchmark_generator.domain.paraphrase_evaluation_manager import ParaphraseEvaluationManager


def valid_result(sql: str, final: str | None = None) -> ValidationResult:
    return ValidationResult(
        original_query=sql,
        final_query=final or sql,
        status=ValidationStatus.VALID,
        message="ok",
        correction_attempts=0,
    )


def invalid_result(
    sql: str, message: str = "no rows", status: ValidationStatus = ValidationStatus.DISCARDED_NO_ROWS
) -> ValidationResult:
    return ValidationResult(
        original_query=sql,
        final_query=sql,
        status=status,
        message=message,
        correction_attempts=0,
    )


@pytest.fixture
def make_validation_result():
    """Factory: valid/invalid ValidationResult builders, for parametrizing tests."""
    return {"valid": valid_result, "invalid": invalid_result}


class FakeConnection:
    """Stands in for PostgresConnection. Configurable per test via .fetch_all_result."""

    def __init__(self, **_kwargs) -> None:
        self.fetch_all_result: list[dict] = [{"x": 1}]
        self.fetch_one_result: dict = {"total": 1}
        self.connected = False
        self.statement_timeouts: list[int] = []

    def connect(self) -> None:
        self.connected = True

    def fetch_all(self, _query: str):
        return self.fetch_all_result

    def fetch_one(self, _query: str):
        return self.fetch_one_result

    def rollback(self) -> None:
        pass

    def commit(self) -> None:
        pass

    @contextmanager
    def statement_timeout(self, milliseconds: int):
        self.statement_timeouts.append(milliseconds)
        yield self


@pytest.fixture
def fake_connection() -> FakeConnection:
    return FakeConnection()


@pytest.fixture
def mock_validator() -> MagicMock:
    """A MagicMock standing in for SQLValidator; tests set .validate.return_value/.side_effect."""
    return MagicMock()


@pytest.fixture
def benchmark_manager(mock_validator: MagicMock) -> BenchmarkManager:
    """A BenchmarkManager wired with mock generators and the shared mock_validator.

    Generation calls are not exercised through this fixture (its generators
    are bare Mocks) — it targets curation, revalidation and lifecycle methods
    that don't need real generation behaviour.
    """
    return BenchmarkManager(
        question_generator=MagicMock(),
        paraphrase_generator=MagicMock(),
        initial_sql_generator=MagicMock(),
        sql_rewriter=MagicMock(),
        sql_generator=MagicMock(),
        question_by_persona_generator=MagicMock(),
        sql_validator=mock_validator,
        paraphrase_evaluation_manager_factory=ParaphraseEvaluationManager,
        sql_dialect="PostgreSQL",
    )
