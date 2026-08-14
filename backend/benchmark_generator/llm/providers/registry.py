from typing import Callable

from benchmark_generator.llm.providers.base import LLMService
from benchmark_generator.llm.providers.groq_service import GroqService
from benchmark_generator.llm.providers.ollama_service import OllamaService
from benchmark_generator.llm.providers.openai_service import OpenAIService
from benchmark_generator.llm.settings import LLMSettings

ProviderFactory = Callable[[LLMSettings], LLMService]


def _build_openai(settings: LLMSettings) -> LLMService:
    return OpenAIService(
        api_key=settings.api_key,
        model=settings.model,
        base_url=settings.base_url,
        temperature=settings.temperature,
    )


def _build_ollama(settings: LLMSettings) -> LLMService:
    return OllamaService(
        model=settings.model,
        base_url=settings.base_url or "http://localhost:11434",
        timeout=settings.timeout,
    )


def _build_groq(settings: LLMSettings) -> LLMService:
    return GroqService(
        api_key=settings.api_key,
        model=settings.model,
        base_url=settings.base_url,
        temperature=settings.temperature,
        timeout=settings.timeout,
    )


_REGISTRY: dict[str, ProviderFactory] = {
    "openai": _build_openai,
    "ollama": _build_ollama,
    "groq": _build_groq,
}


def register_provider(name: str, factory: ProviderFactory) -> None:
    """
    Register a custom provider so it can be selected via LLM_PROVIDER=<name>.
    """
    _REGISTRY[name.lower()] = factory


def available_providers() -> list[str]:
    return sorted(_REGISTRY)


def provider_catalog() -> list[dict]:
    return [
        {
            "id": "groq",
            "label": "Groq",
            "requires_credential": True,
            "supports_custom_base_url": True,
            "supports_temperature": True,
            "default_credential_ref": "groq_default",
            "models": ["openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
        },
        {
            "id": "ollama",
            "label": "Ollama",
            "requires_credential": False,
            "supports_custom_base_url": True,
            "supports_temperature": False,
            "default_credential_ref": None,
            "models": ["llama3.1", "qwen2.5-coder"],
        },
        {
            "id": "openai",
            "label": "OpenAI",
            "requires_credential": True,
            "supports_custom_base_url": True,
            "supports_temperature": True,
            "default_credential_ref": "openai_default",
            "models": ["gpt-5-mini", "gpt-5"],
        },
    ]


def build_llm_service(settings: LLMSettings) -> LLMService:
    try:
        factory = _REGISTRY[settings.provider.lower()]
    except KeyError:
        raise ValueError(
            f"Unknown LLM provider {settings.provider!r}. "
            f"Available: {', '.join(available_providers())}"
        ) from None
    return factory(settings)
