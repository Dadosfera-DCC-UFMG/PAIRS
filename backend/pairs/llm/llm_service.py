"""Backwards-compatible re-exports; implementations live in `pairs.llm.providers`."""

from pairs.llm.providers.base import LLMService, T
from pairs.llm.providers.groq_service import GroqService
from pairs.llm.providers.ollama_service import OllamaService
from pairs.llm.providers.openai_service import OpenAIService

__all__ = ["LLMService", "OpenAIService", "OllamaService", "GroqService", "T"]
