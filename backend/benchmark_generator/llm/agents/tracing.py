"""Types the execution layer (executor.py) produces and consumes: a task
description going in, a typed result + trace coming out."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Generic, TypeVar

from benchmark_generator.llm.agents.roles import AgentRole

T = TypeVar("T")


@dataclass(frozen=True)
class TaskMetadata:
    run_id: str | None = None
    job_id: str | None = None
    dataset_id: str | None = None
    prompt_name: str | None = None


@dataclass(frozen=True)
class TaskRequirements:
    structured_output: bool = True


@dataclass(frozen=True)
class AgentTask(Generic[T]):
    role: AgentRole
    prompt: str
    response_model: type[T] | None
    metadata: TaskMetadata = field(default_factory=TaskMetadata)
    requirements: TaskRequirements = field(default_factory=TaskRequirements)


class AgentErrorCategory(str, Enum):
    TIMEOUT = "timeout"
    RATE_LIMIT = "rate_limit"
    AUTHENTICATION = "authentication"
    PROVIDER_UNAVAILABLE = "provider_unavailable"
    INVALID_STRUCTURED_OUTPUT = "invalid_structured_output"
    UNKNOWN = "unknown"


def classify_error(exc: Exception) -> AgentErrorCategory:
    try:
        from pydantic import ValidationError
        if isinstance(exc, ValidationError):
            return AgentErrorCategory.INVALID_STRUCTURED_OUTPUT
    except ImportError:
        pass

    message = str(exc).lower()
    if "timeout" in message or "timed out" in message:
        return AgentErrorCategory.TIMEOUT
    if "rate limit" in message or "429" in message:
        return AgentErrorCategory.RATE_LIMIT
    if "unauthorized" in message or "401" in message or "403" in message or "api key" in message:
        return AgentErrorCategory.AUTHENTICATION
    if "connection" in message or "unavailable" in message or "503" in message:
        return AgentErrorCategory.PROVIDER_UNAVAILABLE
    return AgentErrorCategory.UNKNOWN


@dataclass(frozen=True)
class AttemptRecord:
    agent_name: str
    attempt: int
    status: str  # "success" | "failed"
    latency_ms: float
    error_category: str | None = None
    error_message: str | None = None


@dataclass(frozen=True)
class AgentExecutionTrace:
    role: str
    agent_name: str
    provider: str
    model: str
    selection_strategy: str
    selection_reason: str
    attempts: tuple[AttemptRecord, ...]
    fallback_used: bool
    status: str  # "success" | "failed"
    latency_ms: float


@dataclass(frozen=True)
class AgentResult(Generic[T]):
    value: T
    trace: AgentExecutionTrace


_MAX_DETAIL_LENGTH = 160


def _summarize_attempts(attempts: tuple[AttemptRecord, ...]) -> str:
    """One line per attempt with its category and the provider's own error
    text, truncated — this is what makes it into HTTPException.detail and
    the job's error field, so it needs to say *why*, not just *that* every
    agent failed."""
    if not attempts:
        return "no attempts were made (no agent configured or enabled for this role)"

    lines = []
    for attempt in attempts:
        detail = (attempt.error_message or "no error message captured").strip()
        if len(detail) > _MAX_DETAIL_LENGTH:
            detail = detail[: _MAX_DETAIL_LENGTH - 1].rstrip() + "…"
        lines.append(
            f"{attempt.agent_name} attempt {attempt.attempt} "
            f"[{attempt.error_category or 'unknown'}]: {detail}"
        )
    return " | ".join(lines)


class AgentExecutionError(RuntimeError):
    """Every configured agent (primary + fallback chain) failed. Carries the
    full trace so the caller can inspect what was tried, and builds a
    human-readable message from each attempt's actual error instead of just
    naming the agents that were tried."""

    def __init__(self, role: str, trace: AgentExecutionTrace):
        message = (
            f"Could not complete the '{role}' step — every configured agent "
            f"failed. {_summarize_attempts(trace.attempts)}"
        )
        super().__init__(message)
        self.trace = trace
