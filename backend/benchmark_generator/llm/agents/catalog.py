"""AgentCatalog: the source of truth for agent/model profiles.

It does not choose which agent handles a request — that's the router's job
(`llm.agents.routing`). The catalog only validates, resolves references, and
answers questions about what's configured.
"""

from __future__ import annotations

from dataclasses import asdict

from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
from benchmark_generator.llm.agents.roles import AgentRole


class AgentCatalog:
    def __init__(self, configuration: AgentConfiguration):
        self._config = configuration

    @property
    def configuration(self) -> AgentConfiguration:
        return self._config

    def get(self, agent_name: str) -> AgentProfile:
        try:
            return self._config.agents[agent_name]
        except KeyError:
            raise KeyError(f"No agent profile named {agent_name!r}") from None

    def model_profile(self, name: str) -> ModelProfile:
        try:
            return self._config.model_profiles[name]
        except KeyError:
            raise KeyError(f"No model profile named {name!r}") from None

    def candidates_for(self, role: AgentRole) -> tuple[AgentProfile, ...]:
        return tuple(
            agent for agent in self._config.agents.values()
            if agent.role == role and agent.enabled
        )

    def agent_for_role(self, role: AgentRole) -> str:
        """The statically configured agent name for a role.

        :raises KeyError: if no assignment exists for this role.
        """
        try:
            return self._config.static_assignments[role]
        except KeyError:
            raise KeyError(f"No static assignment configured for role {role!r}") from None

    def validate(self) -> None:
        """Check every reference resolves and no fallback cycle exists.

        :raises ValueError: on the first inconsistency found.
        """
        for agent in self._config.agents.values():
            if agent.model_profile not in self._config.model_profiles:
                raise ValueError(
                    f"Agent {agent.name!r} references unknown model profile "
                    f"{agent.model_profile!r}"
                )
            for fallback_name in agent.fallback_agents:
                if fallback_name not in self._config.agents:
                    raise ValueError(
                        f"Agent {agent.name!r} references unknown fallback agent "
                        f"{fallback_name!r}"
                    )
                fallback = self._config.agents[fallback_name]
                if fallback.role != agent.role:
                    raise ValueError(
                        f"Fallback agent {fallback_name!r} declares role "
                        f"{fallback.role.value!r}, expected {agent.role.value!r}"
                    )
            if agent.max_attempts < 1:
                raise ValueError(
                    f"Agent {agent.name!r} must have at least one attempt"
                )
            if agent.concurrency_limit is not None and agent.concurrency_limit < 1:
                raise ValueError(
                    f"Agent {agent.name!r} has an invalid concurrency limit"
                )

        for name, profile in self._config.model_profiles.items():
            if not profile.provider.strip():
                raise ValueError(f"Model profile {name!r} has no provider")
            if not profile.model.strip():
                raise ValueError(f"Model profile {name!r} has no model")
            if profile.timeout_seconds < 1:
                raise ValueError(f"Model profile {name!r} has an invalid timeout")
            if profile.temperature is not None and not 0 <= profile.temperature <= 2:
                raise ValueError(
                    f"Model profile {name!r} temperature must be between 0 and 2"
                )
            if profile.max_output_tokens is not None and profile.max_output_tokens < 1:
                raise ValueError(
                    f"Model profile {name!r} has invalid max_output_tokens"
                )

        self._check_fallback_cycles()

        for role, agent_name in self._config.static_assignments.items():
            if agent_name not in self._config.agents:
                raise ValueError(
                    f"Static assignment for role {role!r} references unknown agent "
                    f"{agent_name!r}"
                )
            assigned = self._config.agents[agent_name]
            if assigned.role != role:
                raise ValueError(
                    f"Agent {agent_name!r} is assigned to role {role!r} but declares "
                    f"role {assigned.role!r}"
                )

    def snapshot(self) -> dict:
        """A JSON-safe view of the configuration, with no secrets — model
        profiles only ever carry a `credential_ref`, never a resolved key."""
        return {
            "default_model_profile": self._config.default_model_profile,
            "model_profiles": {
                name: asdict(profile)
                for name, profile in self._config.model_profiles.items()
            },
            "agents": {
                name: {**asdict(agent), "role": agent.role.value, "tags": sorted(agent.tags)}
                for name, agent in self._config.agents.items()
            },
            "static_assignments": {
                role.value: agent_name
                for role, agent_name in self._config.static_assignments.items()
            },
        }

    def _check_fallback_cycles(self) -> None:
        visiting: set[str] = set()
        visited: set[str] = set()

        def visit(name: str) -> None:
            if name in visited:
                return
            if name in visiting:
                raise ValueError(f"Fallback cycle detected involving agent {name!r}")
            visiting.add(name)
            for fallback_name in self._config.agents[name].fallback_agents:
                visit(fallback_name)
            visiting.discard(name)
            visited.add(name)

        for name in self._config.agents:
            visit(name)
