from dataclasses import dataclass
from typing import Any

from benchmark_generator.llm.prompt.loader.loaders import FilePromptLoader
from benchmark_generator.llm.prompt_builder import PromptBuilder
from benchmark_generator.llm.providers.base import LLMService
from benchmark_generator.llm.providers.registry import build_llm_service
from benchmark_generator.llm.settings import LLMSettings


@dataclass(frozen=True)
class LLMContext:
    """
    Central configuration for all LLM-based generators.
    """
    llm_service: LLMService
    prompt_builder: PromptBuilder


def build_llm_context(settings: LLMSettings | None = None) -> LLMContext:
    """
    Build a context from settings, derived from the environment when omitted.
    """
    settings = settings or LLMSettings.from_env()
    return LLMContext(
        llm_service=build_llm_service(settings),
        prompt_builder=PromptBuilder(
            loader=FilePromptLoader(settings.prompts_dir),
            locale=settings.locale,
        ),
    )


_active: LLMContext | None = None


def get_default_llm_context() -> LLMContext:
    """
    Active context, built on first use.
    """
    global _active
    if _active is None:
        _active = build_llm_context()
    return _active


def set_default_llm_context(context: LLMContext) -> LLMContext:
    global _active
    _active = context
    return _active


def configure_llm(**overrides: Any) -> LLMContext:
    """
    Swap the active context, e.g. configure_llm(provider="ollama", model="llama3.1").
    """
    settings = LLMSettings.from_env().with_overrides(**overrides)
    return set_default_llm_context(build_llm_context(settings))


def reset_default_llm_context() -> None:
    global _active
    _active = None


class _MemberProxy:
    """
    Forwards attribute access to a member of the active context, so no client
    is created until a generator actually calls into it, and so a later
    `configure_llm` is picked up by callers that already hold this object.
    """

    def __init__(self, member: str):
        self._member = member

    def _target(self) -> Any:
        return getattr(get_default_llm_context(), self._member)

    def __getattr__(self, name: str) -> Any:
        return getattr(self._target(), name)

    def __repr__(self) -> str:
        return repr(self._target())


class _ContextProxy:
    llm_service = _MemberProxy("llm_service")
    prompt_builder = _MemberProxy("prompt_builder")


default_llm_context = _ContextProxy()
