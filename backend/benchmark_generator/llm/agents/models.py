from dataclasses import dataclass, field

from benchmark_generator.llm.agents.roles import AgentRole


@dataclass(frozen=True)
class ModelProfile:
    """Describes how to reach a model: provider, model name and call params.

    `credential_ref` is a logical reference (e.g. "openai_default"), resolved
    to a real secret at runtime by a CredentialResolver — never stored here.
    """

    provider: str
    model: str
    temperature: float | None = None
    timeout_seconds: int = 300
    base_url: str | None = None
    credential_ref: str | None = None
    max_output_tokens: int | None = None


@dataclass(frozen=True)
class AgentProfile:
    """Combines a role with a model profile and execution policy.

    Separate from ModelProfile so two agents can share a model with
    different policies (e.g. retry count).
    """

    name: str
    role: AgentRole
    model_profile: str
    max_attempts: int = 1
    fallback_agents: tuple[str, ...] = ()
    concurrency_limit: int | None = None
    tags: frozenset[str] = field(default_factory=frozenset)
    enabled: bool = True
