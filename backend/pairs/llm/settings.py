import os
from dataclasses import dataclass, replace

from dotenv import load_dotenv


@dataclass(frozen=True)
class LLMSettings:
    """
    Resolved configuration for the LLM stack.

    Every field can be set through environment variables (see `from_env`),
    or overridden programmatically with `dataclasses.replace`.
    """
    provider: str = "openai"
    model: str = "gpt-5-mini"
    api_key: str | None = None
    base_url: str | None = None
    temperature: float = 0.8
    timeout: int = 300

    locale: str = "pt_BR"
    prompts_dir: str = "prompts"

    @classmethod
    def from_env(cls) -> "LLMSettings":
        load_dotenv()
        defaults = cls()
        provider = os.getenv("LLM_PROVIDER", defaults.provider).lower()

        return cls(
            provider=provider,
            model=os.getenv("LLM_MODEL") or _default_model(provider, defaults.model),
            api_key=os.getenv("LLM_API_KEY") or _provider_api_key(provider),
            base_url=os.getenv("LLM_BASE_URL") or _provider_base_url(provider),
            temperature=float(os.getenv("LLM_TEMPERATURE", defaults.temperature)),
            timeout=int(os.getenv("LLM_TIMEOUT", defaults.timeout)),
            locale=os.getenv("LLM_LOCALE", defaults.locale),
            prompts_dir=os.getenv("PROMPTS_DIR", defaults.prompts_dir),
        )

    def with_overrides(self, **kwargs) -> "LLMSettings":
        return replace(self, **kwargs)


def _default_model(provider: str, fallback: str) -> str:
    return {
        "ollama": "llama3.1",
        "openai": "gpt5-mini",
        "groq": "openai/gpt-oss-20b",
    }.get(provider, fallback)


def _provider_api_key(provider: str) -> str | None:
    if provider == "groq":
        return os.getenv("GROQ_API_KEY") or os.getenv("OPENAI_API_KEY")
    return os.getenv("OPENAI_API_KEY")


def _provider_base_url(provider: str) -> str | None:
    if provider == "groq":
        return os.getenv("GROQ_BASE_URL")
    return os.getenv("OPENAI_BASE_URL")
