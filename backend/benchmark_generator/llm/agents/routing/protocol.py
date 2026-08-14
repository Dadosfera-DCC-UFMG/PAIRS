from dataclasses import dataclass
from typing import Protocol

from benchmark_generator.llm.agents.roles import AgentRole


@dataclass(frozen=True)
class AgentSelection:
    """Explains which agent was picked and why — even the static router
    reports a reason, since this feeds provenance/telemetry either way."""

    agent_name: str
    reason: str
    strategy: str
    alternatives_considered: tuple[str, ...] = ()


class AgentRouter(Protocol):
    def select(self, role: AgentRole) -> AgentSelection:
        """Choose which agent should handle a role.

        Selection is deliberately separate from execution: this decides
        *who*, never calls the LLM itself.
        """
        ...
