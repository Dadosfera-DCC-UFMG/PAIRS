from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.routing.protocol import AgentSelection, AgentRouter


class StaticAgentRouter(AgentRouter):
    """Deterministic router: one configured agent per role, no runtime
    signals involved. This is the entry point future strategies (rule-based,
    difficulty-aware, ...) will replace behind the same AgentRouter contract.
    """

    strategy = "static"

    def __init__(self, catalog: AgentCatalog):
        self._catalog = catalog

    def select(self, role: AgentRole) -> AgentSelection:
        agent_name = self._catalog.agent_for_role(role)
        return AgentSelection(
            agent_name=agent_name,
            reason=f"configured_default_for_role:{role.value}",
            strategy=self.strategy,
        )
