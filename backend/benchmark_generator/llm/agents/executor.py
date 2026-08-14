"""AgentExecutor: the only layer that combines selection, client and
execution policy — retries within an agent, falls back to the next
configured agent, and returns a full trace either way.

Generators never see this directly; they keep calling
`llm_service.generate_response(...)` / `.generate_structured_response(...)`
against a `RoutedLLMService`, which builds the `AgentTask` and unwraps the
`AgentResult` for them (see runtime.py:AgentRuntime.routed_service_for).
"""

from __future__ import annotations

import time
from typing import TYPE_CHECKING, Callable, TypeVar

from benchmark_generator.llm.agents.tracing import (
    AgentExecutionError,
    AgentExecutionTrace,
    AgentResult,
    AgentTask,
    AttemptRecord,
    TaskMetadata,
    TaskRequirements,
    classify_error,
)

if TYPE_CHECKING:
    from benchmark_generator.llm.agents.catalog import AgentCatalog
    from benchmark_generator.llm.agents.client_factory import LLMClientFactory
    from benchmark_generator.llm.agents.roles import AgentRole
    from benchmark_generator.llm.agents.routing.protocol import AgentRouter

T = TypeVar("T")


class AgentExecutor:
    def __init__(
        self,
        catalog: "AgentCatalog",
        router: "AgentRouter",
        client_factory: "LLMClientFactory",
    ):
        self._catalog = catalog
        self._router = router
        self._client_factory = client_factory

    def execute(self, task: AgentTask[T]) -> AgentResult[T]:
        selection = self._router.select(task.role)
        chain = self._resolve_chain(selection.agent_name)

        attempts: list[AttemptRecord] = []
        for position, agent_name in enumerate(chain):
            agent = self._catalog.get(agent_name)
            if not agent.enabled:
                continue
            model_profile = self._catalog.model_profile(agent.model_profile)
            service = self._client_factory.get(model_profile)

            for attempt in range(1, agent.max_attempts + 1):
                started = time.monotonic()
                try:
                    value = self._call(service, task)
                except Exception as exc:  # noqa: BLE001 — classified below, re-raised only after every fallback is exhausted
                    latency_ms = (time.monotonic() - started) * 1000
                    attempts.append(AttemptRecord(
                        agent_name=agent_name, attempt=attempt, status="failed",
                        latency_ms=latency_ms,
                        error_category=classify_error(exc).value,
                        error_message=str(exc),
                    ))
                    continue

                latency_ms = (time.monotonic() - started) * 1000
                attempts.append(AttemptRecord(
                    agent_name=agent_name, attempt=attempt, status="success",
                    latency_ms=latency_ms,
                ))
                trace = AgentExecutionTrace(
                    role=task.role.value,
                    agent_name=agent_name,
                    provider=model_profile.provider,
                    model=model_profile.model,
                    selection_strategy=selection.strategy,
                    selection_reason=selection.reason,
                    attempts=tuple(attempts),
                    fallback_used=position > 0,
                    status="success",
                    latency_ms=sum(a.latency_ms for a in attempts),
                )
                return AgentResult(value=value, trace=trace)

        last_agent_name = attempts[-1].agent_name if attempts else selection.agent_name
        last_agent = self._catalog.get(last_agent_name)
        last_model_profile = self._catalog.model_profile(last_agent.model_profile)
        trace = AgentExecutionTrace(
            role=task.role.value,
            agent_name=last_agent_name,
            provider=last_model_profile.provider,
            model=last_model_profile.model,
            selection_strategy=selection.strategy,
            selection_reason=selection.reason,
            attempts=tuple(attempts),
            fallback_used=len(chain) > 1,
            status="failed",
            latency_ms=sum(a.latency_ms for a in attempts),
        )
        raise AgentExecutionError(task.role.value, trace=trace)

    def _call(self, service, task: AgentTask[T]):
        if task.response_model is None:
            return service.generate_response(task.prompt)
        return service.generate_structured_response(task.prompt, task.response_model)

    def _resolve_chain(self, start_agent_name: str) -> list[str]:
        """Primary agent, then its fallback_agents, breadth-first. Cycles
        can't occur — AgentCatalog.validate() rejects them at construction —
        but `seen` still guards against a diamond (two agents sharing a
        fallback) being tried twice."""
        chain: list[str] = []
        seen: set[str] = set()
        queue = [start_agent_name]
        while queue:
            name = queue.pop(0)
            if name in seen:
                continue
            seen.add(name)
            chain.append(name)
            queue.extend(self._catalog.get(name).fallback_agents)
        return chain


class RoutedLLMService:
    """Makes an `AgentExecutor` look like an `LLMService` to a generator, so
    generators keep calling `.generate_response(...)` /
    `.generate_structured_response(...)` unmodified while every call
    actually goes through role-based retry/fallback/trace."""

    def __init__(
        self,
        role: "AgentRole",
        execute: Callable[[AgentTask], AgentResult],
        metadata: TaskMetadata | None = None,
    ):
        self._role = role
        self._execute = execute
        self._metadata = metadata or TaskMetadata()

    def generate_response(self, prompt: str) -> str:
        task = AgentTask(
            role=self._role, prompt=prompt, response_model=None,
            metadata=self._metadata, requirements=TaskRequirements(structured_output=False),
        )
        return self._execute(task).value

    def generate_structured_response(self, prompt: str, response_model):
        task = AgentTask(
            role=self._role, prompt=prompt, response_model=response_model,
            metadata=self._metadata, requirements=TaskRequirements(structured_output=True),
        )
        return self._execute(task).value
