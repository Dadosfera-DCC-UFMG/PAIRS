from __future__ import annotations

import pytest

from benchmark_generator.llm.credentials.environment import EnvironmentCredentialResolver


def test_registered_ref_resolves_from_its_env_var(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai")
    resolver = EnvironmentCredentialResolver()

    assert resolver.resolve("openai_default", "openai") == "sk-openai"


def test_unregistered_ref_raises():
    resolver = EnvironmentCredentialResolver()

    with pytest.raises(KeyError):
        resolver.resolve("not_registered", "openai")


def test_custom_ref_can_be_registered(monkeypatch):
    monkeypatch.setenv("MY_KEY", "sk-custom")
    resolver = EnvironmentCredentialResolver()
    resolver.register("my_ref", "MY_KEY")

    assert resolver.resolve("my_ref", "openai") == "sk-custom"


def test_no_ref_falls_back_to_llm_api_key_override(monkeypatch):
    monkeypatch.setenv("LLM_API_KEY", "sk-override")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-openai")
    resolver = EnvironmentCredentialResolver()

    assert resolver.resolve(None, "openai") == "sk-override"


def test_no_ref_falls_back_to_provider_default_env_var(monkeypatch):
    monkeypatch.delenv("LLM_API_KEY", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "sk-groq")
    resolver = EnvironmentCredentialResolver()

    assert resolver.resolve(None, "groq") == "sk-groq"
