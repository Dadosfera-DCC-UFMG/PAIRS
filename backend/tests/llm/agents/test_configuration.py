from __future__ import annotations

from pathlib import Path

import pytest
import yaml

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.roles import AgentRole

_OVERRIDE_YAML = """
default_model_profile: strong

model_profiles:
  strong:
    provider: openai
    model: gpt-5
    temperature: 0.2
    timeout_seconds: 120
    credential_ref: openai_default
  cheap:
    provider: groq
    model: fast-model

agents:
  sql_designer_strong:
    role: sql_designer
    model_profile: strong
    max_attempts: 2
  paraphraser_cheap:
    role: paraphraser
    model_profile: cheap

routing:
  static_assignments:
    sql_designer: sql_designer_strong
    paraphraser: paraphraser_cheap

prompts:
  prompts_dir: custom/prompts/path
  locale: en_US
"""


def test_load_with_no_override_uses_the_packaged_default(monkeypatch):
    monkeypatch.delenv("AGENT_CONFIG_PATH", raising=False)

    config = AgentConfiguration.load()
    catalog = AgentCatalog(config)
    catalog.validate()

    assert config.prompts_dir == "prompts"
    assert config.locale == "pt_BR"
    for role in AgentRole:
        assert catalog.agent_for_role(role) is not None


def test_load_honors_agent_config_path_override_entirely(monkeypatch, tmp_path):
    override_path = tmp_path / "override.yaml"
    override_path.write_text(_OVERRIDE_YAML)
    monkeypatch.setenv("AGENT_CONFIG_PATH", str(override_path))

    config = AgentConfiguration.load()

    assert config.default_model_profile == "strong"
    assert config.model_profiles["strong"].model == "gpt-5"
    assert config.model_profiles["cheap"].provider == "groq"
    assert config.prompts_dir == "custom/prompts/path"
    assert config.locale == "en_US"
    # Only the two roles present in the override are assigned — no merge
    # with the packaged default's other five roles.
    assert set(config.static_assignments) == {AgentRole.SQL_DESIGNER, AgentRole.PARAPHRASER}


def test_from_yaml_parses_agent_fields():
    data = yaml.safe_load(_OVERRIDE_YAML)

    config = AgentConfiguration.from_mapping(data)

    agent = config.agents["sql_designer_strong"]
    assert agent.role == AgentRole.SQL_DESIGNER
    assert agent.model_profile == "strong"
    assert agent.max_attempts == 2


def test_from_yaml_missing_file_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        AgentConfiguration.from_yaml(tmp_path / "does-not-exist.yaml")


def test_from_mapping_rejects_unknown_role():
    with pytest.raises(ValueError):
        AgentConfiguration.from_mapping({
            "model_profiles": {"default": {"provider": "openai", "model": "m"}},
            "agents": {"a": {"role": "not_a_role", "model_profile": "default"}},
        })


def test_default_config_file_exists_at_project_root():
    from benchmark_generator.llm.agents.configuration import _default_config_path
    path = _default_config_path()
    assert path.exists()
    assert path.name == "agents_config.yaml"
