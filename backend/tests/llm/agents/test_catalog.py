from __future__ import annotations

import pytest

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.settings import LLMSettings


def test_from_env_assigns_every_role_to_the_same_implicit_profile(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("LLM_MODEL", "gpt-5-mini")
    settings = LLMSettings.from_env()

    config = AgentConfiguration.from_env(settings)
    catalog = AgentCatalog(config)
    catalog.validate()

    for role in AgentRole:
        agent_name = catalog.agent_for_role(role)
        agent = catalog.get(agent_name)
        assert agent.role == role
        profile = catalog.model_profile(agent.model_profile)
        assert profile.provider == "openai"
        assert profile.model == "gpt-5-mini"


def test_candidates_for_role_excludes_disabled_agents():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="default"),
            "b": AgentProfile(
                name="b", role=AgentRole.PARAPHRASER, model_profile="default", enabled=False
            ),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    candidates = catalog.candidates_for(AgentRole.PARAPHRASER)

    assert [a.name for a in candidates] == ["a"]


def test_validate_rejects_unknown_model_profile_reference():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="missing"),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    with pytest.raises(ValueError, match="unknown model profile"):
        catalog.validate()


def test_validate_rejects_unknown_fallback_agent():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(
                name="a",
                role=AgentRole.PARAPHRASER,
                model_profile="default",
                fallback_agents=("ghost",),
            ),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    with pytest.raises(ValueError, match="unknown fallback agent"):
        catalog.validate()


def test_validate_detects_fallback_cycle():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(
                name="a", role=AgentRole.PARAPHRASER, model_profile="default",
                fallback_agents=("b",),
            ),
            "b": AgentProfile(
                name="b", role=AgentRole.PARAPHRASER, model_profile="default",
                fallback_agents=("a",),
            ),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    with pytest.raises(ValueError, match="cycle"):
        catalog.validate()


def test_validate_rejects_static_assignment_with_mismatched_role():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={"default": ModelProfile(provider="openai", model="m")},
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="default"),
        },
        static_assignments={AgentRole.SQL_REPAIRER: "a"},
    )
    catalog = AgentCatalog(config)

    with pytest.raises(ValueError, match="declares role"):
        catalog.validate()


def test_agent_for_role_raises_when_unassigned():
    catalog = AgentCatalog(AgentConfiguration(default_model_profile="default"))

    with pytest.raises(KeyError):
        catalog.agent_for_role(AgentRole.PARAPHRASER)


def test_snapshot_contains_no_secrets_and_is_json_safe():
    config = AgentConfiguration(
        default_model_profile="default",
        model_profiles={
            "default": ModelProfile(provider="openai", model="m", credential_ref="openai_default")
        },
        agents={
            "a": AgentProfile(name="a", role=AgentRole.PARAPHRASER, model_profile="default"),
        },
        static_assignments={AgentRole.PARAPHRASER: "a"},
    )
    catalog = AgentCatalog(config)

    snapshot = catalog.snapshot()

    import json
    serialized = json.dumps(snapshot)  # raises if not JSON-safe
    assert "credential_ref" in serialized
    assert "api_key" not in serialized
    assert snapshot["static_assignments"] == {"paraphraser": "a"}
