from __future__ import annotations

import pytest

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.executor import AgentExecutor, RoutedLLMService
from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.routing.static import StaticAgentRouter
from benchmark_generator.llm.agents.tracing import (
    AgentExecutionError,
    AgentTask,
    TaskMetadata,
)


class _FakeService:
    """Records calls; `responses` is a queue of results-or-exceptions."""

    def __init__(self, responses):
        self._responses = list(responses)
        self.calls = 0

    def _next(self):
        self.calls += 1
        result = self._responses.pop(0)
        if isinstance(result, Exception):
            raise result
        return result

    def generate_response(self, prompt: str) -> str:
        return self._next()

    def generate_structured_response(self, prompt: str, response_model):
        return self._next()


class _FakeClientFactory:
    """Maps model_profile name -> pre-built fake service, by identity."""

    def __init__(self, services_by_model: dict[str, _FakeService]):
        self._services_by_model = services_by_model

    def get(self, model_profile):
        return self._services_by_model[model_profile.model]


def _catalog_with(agents: dict[str, AgentProfile], model_profiles: dict[str, ModelProfile],
                   static_assignments: dict[AgentRole, str]) -> AgentCatalog:
    return AgentCatalog(AgentConfiguration(
        default_model_profile="default",
        model_profiles=model_profiles,
        agents=agents,
        static_assignments=static_assignments,
    ))


def _task(role: AgentRole, prompt: str = "prompt") -> AgentTask:
    return AgentTask(role=role, prompt=prompt, response_model=None)


class TestSingleAgentSuccess:
    def test_first_attempt_success_returns_value_and_trace(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="m")},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )
        service = _FakeService(["ok"])
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": service}))

        result = executor.execute(_task(AgentRole.PARAPHRASER))

        assert result.value == "ok"
        assert result.trace.status == "success"
        assert result.trace.agent_name == "a"
        assert result.trace.provider == "openai"
        assert result.trace.model == "gpt-5-mini"
        assert result.trace.fallback_used is False
        assert len(result.trace.attempts) == 1
        assert result.trace.attempts[0].status == "success"


class TestRetry:
    def test_retries_within_max_attempts_then_succeeds(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(
                name="a", role=AgentRole.PARAPHRASER, model_profile="m", max_attempts=3,
            )},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )
        service = _FakeService([RuntimeError("timeout"), RuntimeError("timeout"), "ok"])
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": service}))

        result = executor.execute(_task(AgentRole.PARAPHRASER))

        assert result.value == "ok"
        assert service.calls == 3
        assert [a.status for a in result.trace.attempts] == ["failed", "failed", "success"]
        assert result.trace.attempts[0].error_category == "timeout"

    def test_exhausting_attempts_with_no_fallback_raises(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(
                name="a", role=AgentRole.PARAPHRASER, model_profile="m", max_attempts=2,
            )},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )
        service = _FakeService([RuntimeError("boom"), RuntimeError("boom again")])
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": service}))

        with pytest.raises(AgentExecutionError) as excinfo:
            executor.execute(_task(AgentRole.PARAPHRASER))

        assert excinfo.value.trace.status == "failed"
        assert len(excinfo.value.trace.attempts) == 2


class TestFallback:
    def test_falls_back_to_next_agent_after_primary_exhausts_attempts(self):
        catalog = _catalog_with(
            agents={
                "primary": AgentProfile(
                    name="primary", role=AgentRole.SQL_DESIGNER, model_profile="strong",
                    max_attempts=1, fallback_agents=("backup",),
                ),
                "backup": AgentProfile(
                    name="backup", role=AgentRole.SQL_DESIGNER, model_profile="cheap",
                ),
            },
            model_profiles={
                "strong": ModelProfile(provider="openai", model="gpt-5"),
                "cheap": ModelProfile(provider="openai", model="gpt-5-mini"),
            },
            static_assignments={AgentRole.SQL_DESIGNER: "primary"},
        )
        primary_service = _FakeService([RuntimeError("rate limit 429")])
        backup_service = _FakeService(["from-backup"])
        factory = _FakeClientFactory({"gpt-5": primary_service, "gpt-5-mini": backup_service})
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), factory)

        result = executor.execute(_task(AgentRole.SQL_DESIGNER))

        assert result.value == "from-backup"
        assert result.trace.agent_name == "backup"
        assert result.trace.fallback_used is True
        assert len(result.trace.attempts) == 2  # 1 failed on primary + 1 success on backup

    def test_all_agents_in_chain_failing_raises_with_full_trace(self):
        catalog = _catalog_with(
            agents={
                "primary": AgentProfile(
                    name="primary", role=AgentRole.SQL_DESIGNER, model_profile="strong",
                    fallback_agents=("backup",),
                ),
                "backup": AgentProfile(
                    name="backup", role=AgentRole.SQL_DESIGNER, model_profile="cheap",
                ),
            },
            model_profiles={
                "strong": ModelProfile(provider="openai", model="gpt-5"),
                "cheap": ModelProfile(provider="openai", model="gpt-5-mini"),
            },
            static_assignments={AgentRole.SQL_DESIGNER: "primary"},
        )
        primary_service = _FakeService([RuntimeError("boom")])
        backup_service = _FakeService([RuntimeError("boom too")])
        factory = _FakeClientFactory({"gpt-5": primary_service, "gpt-5-mini": backup_service})
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), factory)

        with pytest.raises(AgentExecutionError) as excinfo:
            executor.execute(_task(AgentRole.SQL_DESIGNER))

        assert excinfo.value.trace.agent_name == "backup"
        assert excinfo.value.trace.fallback_used is True
        assert len(excinfo.value.trace.attempts) == 2


class TestStructuredVsUnstructured:
    def test_no_response_model_calls_generate_response(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="m")},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )

        class _RecordingService:
            def generate_response(self, prompt):
                return "text"

            def generate_structured_response(self, prompt, response_model):
                raise AssertionError("should not be called")

        executor = AgentExecutor(
            catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": _RecordingService()})
        )

        result = executor.execute(AgentTask(role=AgentRole.PARAPHRASER, prompt="p", response_model=None))
        assert result.value == "text"

    def test_response_model_calls_generate_structured_response(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="m")},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )

        class _Marker:
            pass

        class _RecordingService:
            def generate_response(self, prompt):
                raise AssertionError("should not be called")

            def generate_structured_response(self, prompt, response_model):
                assert response_model is _Marker
                return "structured"

        executor = AgentExecutor(
            catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": _RecordingService()})
        )

        result = executor.execute(AgentTask(role=AgentRole.PARAPHRASER, prompt="p", response_model=_Marker))
        assert result.value == "structured"


class TestRoutedLLMService:
    def test_generate_response_unwraps_agent_result_value(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="m")},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )
        service = _FakeService(["ok"])
        executor = AgentExecutor(catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": service}))
        routed = RoutedLLMService(AgentRole.PARAPHRASER, executor.execute)

        assert routed.generate_response("hi") == "ok"

    def test_generate_structured_response_passes_response_model_through(self):
        catalog = _catalog_with(
            agents={"a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="m")},
            model_profiles={"m": ModelProfile(provider="openai", model="gpt-5-mini")},
            static_assignments={AgentRole.PARAPHRASER: "a"},
        )

        class _Marker:
            pass

        class _RecordingService:
            def generate_structured_response(self, prompt, response_model):
                assert response_model is _Marker
                return "structured-ok"

        executor = AgentExecutor(
            catalog, StaticAgentRouter(catalog), _FakeClientFactory({"gpt-5-mini": _RecordingService()})
        )
        routed = RoutedLLMService(AgentRole.PARAPHRASER, executor.execute, metadata=TaskMetadata(run_id="r1"))

        assert routed.generate_structured_response("p", _Marker) == "structured-ok"
