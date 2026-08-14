from __future__ import annotations

import pytest

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.routing.static import StaticAgentRouter


def _catalog() -> AgentCatalog:
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="default"),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    return AgentCatalog(config)


def test_select_returns_configured_agent_with_deterministic_reason():
    router = StaticAgentRouter(_catalog())

    selection = router.select(AgentRole.PARAPHRASER)

    assert selection.agent_name == "a"
    assert selection.strategy == "static"
    assert selection.reason == "configured_default_for_role:paraphraser"


def test_select_raises_clearly_when_role_has_no_assignment():
    router = StaticAgentRouter(_catalog())

    with pytest.raises(KeyError):
        router.select(AgentRole.SQL_REPAIRER)
