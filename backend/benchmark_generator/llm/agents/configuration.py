"""Declarative configuration for the agent catalog: which model profiles and
agent profiles exist, and which agent handles each role by default.

Two ways to obtain one:

- `AgentConfiguration.load()` — the file-based path, and what `AgentRuntime`
  uses by default. Reads `agents_config.yaml` at the repository root, unless the
  `AGENT_CONFIG_PATH` env var points at a full replacement file (no merging —
  the override file is used as-is, in its entirety).
- `AgentConfiguration.from_env()` — the older, purely env-var compatibility
  path: derives a single implicit model profile from `LLM_*` variables (see
  `llm.settings.LLMSettings`) and assigns every `AgentRole` to an agent built
  from that one profile. Kept for callers that build a runtime without a
  config file (tests, notebooks); not used by `AgentRuntime.default()`.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import yaml

from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.settings import LLMSettings
from benchmark_generator.util.paths import in_repo

DEFAULT_MODEL_PROFILE_NAME = "default"
DEFAULT_PROMPTS_DIR = "prompts"
DEFAULT_LOCALE = "pt_BR"

_CONFIG_PATH_ENV_VAR = "AGENT_CONFIG_PATH"
_DEFAULT_CONFIG_FILENAME = "agents_config.yaml"


def _default_config_path() -> Path:
    """``agents_config.yaml`` at the repository root, beside the compose files."""
    return in_repo(_DEFAULT_CONFIG_FILENAME)


@dataclass(frozen=True)
class AgentConfiguration:
    default_model_profile: str
    model_profiles: dict[str, ModelProfile] = field(default_factory=dict)
    agents: dict[str, AgentProfile] = field(default_factory=dict)
    static_assignments: dict[AgentRole, str] = field(default_factory=dict)
    # Filesystem path to prompt templates and the default locale subfolder
    # under it (see llm/prompt/loader/loaders.py:FilePromptLoader) — kept as
    # a plain '/'-joinable path string, not a keyed reference like the
    # fields above.
    prompts_dir: str = DEFAULT_PROMPTS_DIR
    locale: str = DEFAULT_LOCALE

    @classmethod
    def load(cls, path: str | Path | None = None) -> "AgentConfiguration":
        """The default entry point: load from `AGENT_CONFIG_PATH` if set,
        otherwise from `agents_config.yaml` at the project root. `path`, if
        given, takes precedence over both (mainly for tests)."""
        resolved = Path(path) if path else _resolve_config_path()
        return cls.from_yaml(resolved)

    @classmethod
    def from_yaml(cls, path: str | Path) -> "AgentConfiguration":
        path = Path(path)
        with path.open("r", encoding="utf-8") as fh:
            data = yaml.safe_load(fh)
        if not isinstance(data, dict):
            raise ValueError(f"Agent config at {path} must be a YAML mapping")
        return cls.from_mapping(data)

    @classmethod
    def from_mapping(cls, data: dict[str, Any]) -> "AgentConfiguration":
        try:
            model_profiles = {
                name: ModelProfile(**fields)
                for name, fields in (data.get("model_profiles") or {}).items()
            }
            agents = {
                name: AgentProfile(
                    name=name,
                    role=AgentRole(fields["role"]),
                    model_profile=fields["model_profile"],
                    max_attempts=fields.get("max_attempts", 1),
                    fallback_agents=tuple(fields.get("fallback_agents", ())),
                    concurrency_limit=fields.get("concurrency_limit"),
                    tags=frozenset(fields.get("tags", ())),
                    enabled=fields.get("enabled", True),
                )
                for name, fields in (data.get("agents") or {}).items()
            }
            static_assignments = {
                AgentRole(role): agent_name
                for role, agent_name in (data.get("routing", {}).get("static_assignments") or {}).items()
            }
        except (TypeError, KeyError) as exc:
            raise ValueError(f"Invalid agent configuration: {exc}") from exc

        prompts = data.get("prompts") or {}
        return cls(
            default_model_profile=data.get("default_model_profile", DEFAULT_MODEL_PROFILE_NAME),
            model_profiles=model_profiles,
            agents=agents,
            static_assignments=static_assignments,
            prompts_dir=prompts.get("prompts_dir", DEFAULT_PROMPTS_DIR),
            locale=prompts.get("locale", DEFAULT_LOCALE),
        )

    @classmethod
    def from_env(cls, settings: LLMSettings | None = None) -> "AgentConfiguration":
        """One implicit model profile + one implicit agent per role, all
        pointing at the global `LLM_*` settings — today's behaviour,
        expressed as a (trivial) agent catalog.
        """
        settings = settings or LLMSettings.from_env()
        model_profile = ModelProfile(
            provider=settings.provider,
            model=settings.model,
            temperature=settings.temperature,
            timeout_seconds=settings.timeout,
            base_url=settings.base_url,
            credential_ref=None,
        )

        agents: dict[str, AgentProfile] = {}
        static_assignments: dict[AgentRole, str] = {}
        for role in AgentRole:
            agent_name = f"{role.value}_default"
            agents[agent_name] = AgentProfile(
                name=agent_name,
                role=role,
                model_profile=DEFAULT_MODEL_PROFILE_NAME,
            )
            static_assignments[role] = agent_name

        return cls(
            default_model_profile=DEFAULT_MODEL_PROFILE_NAME,
            model_profiles={DEFAULT_MODEL_PROFILE_NAME: model_profile},
            agents=agents,
            static_assignments=static_assignments,
            prompts_dir=settings.prompts_dir,
            locale=settings.locale,
        )


def _resolve_config_path() -> Path:
    override = os.getenv(_CONFIG_PATH_ENV_VAR)
    return Path(override) if override else _default_config_path()
