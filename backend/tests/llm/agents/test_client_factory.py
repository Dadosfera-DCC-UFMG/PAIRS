from __future__ import annotations

from benchmark_generator.llm.agents.client_factory import LLMClientFactory
from benchmark_generator.llm.agents.models import ModelProfile
from benchmark_generator.llm.providers.openai_service import OpenAIService


class _FakeResolver:
    def __init__(self, key: str = "sk-test"):
        self.key = key
        self.calls: list[tuple] = []

    def resolve(self, credential_ref, provider):
        self.calls.append((credential_ref, provider))
        return self.key


def test_get_builds_service_matching_the_profile():
    factory = LLMClientFactory(_FakeResolver())
    profile = ModelProfile(provider="openai", model="gpt-5-mini", temperature=0.3)

    service = factory.get(profile)

    assert isinstance(service, OpenAIService)
    assert service.model == "gpt-5-mini"
    assert service.temperature == 0.3


def test_get_caches_by_profile_fields():
    factory = LLMClientFactory(_FakeResolver())
    profile = ModelProfile(provider="openai", model="gpt-5-mini")

    first = factory.get(profile)
    second = factory.get(profile)

    assert first is second


def test_get_builds_distinct_clients_for_distinct_profiles():
    factory = LLMClientFactory(_FakeResolver())
    a = ModelProfile(provider="openai", model="gpt-5-mini")
    b = ModelProfile(provider="openai", model="gpt-5")

    assert factory.get(a) is not factory.get(b)


def test_credential_ref_and_provider_are_passed_to_resolver():
    resolver = _FakeResolver()
    factory = LLMClientFactory(resolver)
    profile = ModelProfile(provider="openai", model="m", credential_ref="openai_default")

    factory.get(profile)

    assert resolver.calls == [("openai_default", "openai")]
