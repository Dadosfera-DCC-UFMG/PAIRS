from __future__ import annotations

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.runtime import AgentRuntime
from benchmark_generator.llm.providers.openai_service import OpenAIService


def _two_role_catalog() -> AgentCatalog:
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={
            "sql": ModelProfile(provider="openai", model="gpt-5", temperature=0.1),
            "paraphrase": ModelProfile(provider="openai", model="gpt-5-mini", temperature=0.9),
        },
        agents={
            "sql_agent": AgentProfile(
                name="sql_agent", role=AgentRole.SQL_DESIGNER, model_profile="sql"
            ),
            "paraphrase_agent": AgentProfile(
                name="paraphrase_agent", role=AgentRole.PARAPHRASER, model_profile="paraphrase"
            ),
        },
        static_assignments={
            AgentRole.SQL_DESIGNER: "sql_agent",
            AgentRole.PARAPHRASER: "paraphrase_agent",
        },
    )
    return AgentCatalog(config)


def test_from_env_builds_a_runnable_runtime_with_every_role_assigned(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")

    runtime = AgentRuntime.from_env()

    for role in AgentRole:
        service = runtime.service_for(role)
        assert isinstance(service, OpenAIService)


def test_different_roles_can_resolve_to_different_models(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    runtime = AgentRuntime.from_catalog(_two_role_catalog())

    sql_service = runtime.service_for(AgentRole.SQL_DESIGNER)
    paraphrase_service = runtime.service_for(AgentRole.PARAPHRASER)

    assert sql_service.model == "gpt-5"
    assert paraphrase_service.model == "gpt-5-mini"
    assert sql_service is not paraphrase_service


def test_same_role_resolves_to_a_cached_service(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    runtime = AgentRuntime.from_catalog(_two_role_catalog())

    first = runtime.service_for(AgentRole.SQL_DESIGNER)
    second = runtime.service_for(AgentRole.SQL_DESIGNER)

    assert first is second


def test_invalid_catalog_fails_fast_at_runtime_construction():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={},
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="missing"),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    try:
        AgentRuntime.from_catalog(catalog)
        assert False, "expected ValueError"
    except ValueError:
        pass


def test_selection_for_exposes_routing_reason(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test")
    runtime = AgentRuntime.from_catalog(_two_role_catalog())

    selection = runtime.selection_for(AgentRole.SQL_DESIGNER)

    assert selection.agent_name == "sql_agent"
    assert selection.strategy == "static"


def test_routed_service_for_goes_through_the_executor(monkeypatch):
    import benchmark_generator.llm.agents.client_factory as client_factory_module

    class _FakeService:
        def __init__(self, model: str):
            self.model = model

        def generate_response(self, prompt: str) -> str:
            return f"from-{self.model}"

    monkeypatch.setattr(
        client_factory_module, "build_llm_service",
        lambda settings: _FakeService(settings.model),
    )
    runtime = AgentRuntime.from_catalog(_two_role_catalog())

    routed = runtime.routed_service_for(AgentRole.SQL_DESIGNER)

    assert routed.generate_response("hi") == "from-gpt-5"


def test_execute_returns_result_with_trace(monkeypatch):
    import benchmark_generator.llm.agents.client_factory as client_factory_module

    class _FakeService:
        def generate_response(self, prompt: str) -> str:
            return "ok"

    monkeypatch.setattr(
        client_factory_module, "build_llm_service", lambda settings: _FakeService()
    )
    runtime = AgentRuntime.from_catalog(_two_role_catalog())

    from benchmark_generator.llm.agents.tracing import AgentTask
    result = runtime.execute(AgentTask(role=AgentRole.SQL_DESIGNER, prompt="p", response_model=None))

    assert result.value == "ok"
    assert result.trace.status == "success"
    assert result.trace.role == "sql_designer"
