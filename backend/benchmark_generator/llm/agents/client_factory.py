"""Builds and caches LLMService instances per ModelProfile.

Cache key excludes the resolved secret (credential_ref is a logical name,
not the secret itself) so nothing sensitive lives in the cache key.
"""

from __future__ import annotations

from benchmark_generator.llm.agents.models import ModelProfile
from benchmark_generator.llm.credentials.protocol import CredentialResolver
from benchmark_generator.llm.providers.base import LLMService
from benchmark_generator.llm.providers.registry import build_llm_service
from benchmark_generator.llm.settings import LLMSettings

_DEFAULT_TEMPERATURE = LLMSettings().temperature


class LLMClientFactory:
    def __init__(self, credential_resolver: CredentialResolver):
        self._credential_resolver = credential_resolver
        self._cache: dict[tuple, LLMService] = {}

    def get(self, model_profile: ModelProfile) -> LLMService:
        key = self._cache_key(model_profile)
        cached = self._cache.get(key)
        if cached is None:
            cached = self._build(model_profile)
            self._cache[key] = cached
        return cached

    def _cache_key(self, model_profile: ModelProfile) -> tuple:
        return (
            model_profile.provider,
            model_profile.model,
            model_profile.base_url,
            model_profile.temperature,
            model_profile.timeout_seconds,
            model_profile.credential_ref,
        )

    def _build(self, model_profile: ModelProfile) -> LLMService:
        api_key = self._credential_resolver.resolve(
            model_profile.credential_ref, model_profile.provider
        )
        settings = LLMSettings(
            provider=model_profile.provider,
            model=model_profile.model,
            api_key=api_key,
            base_url=model_profile.base_url,
            temperature=(
                model_profile.temperature
                if model_profile.temperature is not None
                else _DEFAULT_TEMPERATURE
            ),
            timeout=model_profile.timeout_seconds,
        )
        return build_llm_service(settings)
