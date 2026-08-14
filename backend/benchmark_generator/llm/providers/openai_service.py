from logging import getLogger

import openai

from benchmark_generator.llm.providers.base import LLMService, T


class OpenAIService(LLMService):
    def __init__(
        self,
        api_key: str | None,
        model: str,
        base_url: str | None = None,
        temperature: float = 0.8,
    ):
        self.client = openai.OpenAI(api_key=api_key, base_url=base_url)
        self.model = model
        self.temperature = temperature
        self.logger = getLogger("OpenAIService")

    def generate_response(self, prompt: str) -> str:
        response = self.client.responses.create(
            model=self.model,
            input=prompt,
            temperature=self.temperature,
        )

        self.logger.info("Generated response with %d tokens", response.usage.total_tokens)
        return response.output_text

    def generate_structured_response(self, prompt: str, response_model: type[T]) -> T:
        response = self.client.responses.parse(
            model=self.model,
            input=prompt,
            text_format=response_model,
        )

        self.logger.info("Generated structured response with %d tokens", response.usage.total_tokens)
        if (parsed := response.output_parsed) is not None:
            return parsed

        raise ValueError("Failed to parse structured response")
