import os
from dataclasses import dataclass, field

from benchmark_generator.llm.credentials.protocol import CredentialResolver


@dataclass
class EnvironmentCredentialResolver(CredentialResolver):
    """Resolves credential_ref -> env var name, with the same provider-based
    fallback as `LLMSettings.from_env()` when no explicit ref is registered.

    Initial mapping:
        openai_default -> OPENAI_API_KEY
        groq_default    -> GROQ_API_KEY
    """

    ref_env_var: dict[str, str] = field(
        default_factory=lambda: {
            "openai_default": "OPENAI_API_KEY",
            "groq_default": "GROQ_API_KEY",
        }
    )

    def register(self, credential_ref: str, env_var: str) -> None:
        self.ref_env_var[credential_ref] = env_var

    def resolve(self, credential_ref: str | None, provider: str) -> str | None:
        if credential_ref:
            env_var = self.ref_env_var.get(credential_ref)
            if env_var is None:
                raise KeyError(f"No env var registered for credential_ref {credential_ref!r}")
            return os.getenv(env_var)

        override = os.getenv("LLM_API_KEY")
        if override:
            return override
        if provider == "groq":
            return os.getenv("GROQ_API_KEY") or os.getenv("OPENAI_API_KEY")
        return os.getenv("OPENAI_API_KEY")

    def statuses(self) -> list[dict[str, str]]:
        """Return safe credential metadata without exposing env-var names."""
        by_provider = {
            "openai_default": "openai",
            "groq_default": "groq",
        }
        return [
            {
                "ref": ref,
                "provider": by_provider.get(ref, "custom"),
                "status": "configured" if os.getenv(env_var) else "missing",
                "source": "environment",
            }
            for ref, env_var in sorted(self.ref_env_var.items())
        ]
