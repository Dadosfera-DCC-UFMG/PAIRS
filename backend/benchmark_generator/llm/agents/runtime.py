"""AgentRuntime: the assembled catalog + router + client factory + executor,
exposing the two things callers need — a role-scoped `LLMService` adapter
that retries/falls back under the hood (`routed_service_for`), or direct
task execution with the full trace (`execute`). This is what replaces the
single global LLMContext on the main path (see llm.context for the
still-supported compatibility singleton).
"""

from __future__ import annotations

from typing import TypeVar

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.client_factory import LLMClientFactory
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.executor import AgentExecutor, RoutedLLMService
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.routing.protocol import AgentRouter, AgentSelection
from benchmark_generator.llm.agents.routing.static import StaticAgentRouter
from benchmark_generator.llm.agents.tracing import AgentResult, AgentTask, TaskMetadata
from benchmark_generator.llm.credentials.environment import EnvironmentCredentialResolver
from benchmark_generator.llm.credentials.protocol import CredentialResolver
from benchmark_generator.llm.providers.base import LLMService

T = TypeVar("T")


class AgentRuntime:
    def __init__(
        self,
        catalog: AgentCatalog,
        router: AgentRouter,
        client_factory: LLMClientFactory,
    ):
        catalog.validate()
        self._catalog = catalog
        self._router = router
        self._client_factory = client_factory
        self._executor = AgentExecutor(catalog, router, client_factory)

    @classmethod
    def default(cls) -> "AgentRuntime":
        """The runtime `PipelineService` builds when nothing is injected:
        `AgentConfiguration.load()` — agents_config.yaml at the project root,
        or a full override file if `AGENT_CONFIG_PATH` is set."""
        return cls.from_catalog(AgentCatalog(AgentConfiguration.load()))

    @classmethod
    def from_env(cls) -> "AgentRuntime":
        """Pure env-var compatibility path (see `AgentConfiguration.from_env`)
        — not used by `PipelineService` by default; kept for tests/notebooks
        that configure everything through `LLM_*` variables alone."""
        catalog = AgentCatalog(AgentConfiguration.from_env())
        return cls.from_catalog(catalog)

    @classmethod
    def from_catalog(
        cls,
        catalog: AgentCatalog,
        *,
        router: AgentRouter | None = None,
        credential_resolver: CredentialResolver | None = None,
    ) -> "AgentRuntime":
        return cls(
            catalog=catalog,
            router=router or StaticAgentRouter(catalog),
            client_factory=LLMClientFactory(credential_resolver or EnvironmentCredentialResolver()),
        )

    def selection_for(self, role: AgentRole) -> AgentSelection:
        return self._router.select(role)

    def service_for(self, role: AgentRole) -> LLMService:
        """The raw provider client for a role's currently-selected agent —
        no retry, no fallback. Mainly for introspection/tests; generators
        should get a `routed_service_for(role)` instead."""
        selection = self.selection_for(role)
        agent = self._catalog.get(selection.agent_name)
        model_profile = self._catalog.model_profile(agent.model_profile)
        return self._client_factory.get(model_profile)

    def routed_service_for(
        self, role: AgentRole, *, metadata: TaskMetadata | None = None
    ) -> LLMService:
        """An `LLMService`-shaped adapter that routes every call through
        `execute()` — retry within an agent, fallback across agents,
        traced. This is what generators should be constructed with."""
        return RoutedLLMService(role, self.execute, metadata=metadata)

    def execute(self, task: AgentTask[T]) -> AgentResult[T]:
        return self._executor.execute(task)

    @property
    def catalog(self) -> AgentCatalog:
        return self._catalog

    @property
    def prompts_dir(self) -> str:
        return self._catalog.configuration.prompts_dir

    @property
    def locale(self) -> str:
        return self._catalog.configuration.locale
