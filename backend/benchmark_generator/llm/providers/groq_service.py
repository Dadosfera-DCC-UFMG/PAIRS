from logging import getLogger

import openai

from benchmark_generator.llm.providers.base import LLMService, T

DEFAULT_BASE_URL = "https://api.groq.com/openai/v1"


class GroqService(LLMService):
    """
    Groq exposes an OpenAI-compatible API, but only the `chat/completions`
    endpoint (no `responses`), so it cannot reuse `OpenAIService`.
    """

    def __init__(
        self,
        api_key: str | None,
        model: str,
        base_url: str | None = None,
        temperature: float = 0.8,
        timeout: int = 300,
    ):
        self.client = openai.OpenAI(
            api_key=api_key,
            base_url=base_url or DEFAULT_BASE_URL,
            timeout=timeout,
        )
        self.model = model
        self.temperature = temperature
        self.logger = getLogger("GroqService")

    def generate_response(self, prompt: str) -> str:
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[{"role": "user", "content": prompt}],
            temperature=self.temperature,
        )

        self.logger.info("Generated response with %d tokens", response.usage.total_tokens)
        content = response.choices[0].message.content
        if content is None:
            raise ValueError("Groq returned an empty response")
        return content

    def generate_structured_response(self, prompt: str, response_model: type[T]) -> T:
        try:
            response = self.client.chat.completions.parse(
                model=self.model,
                messages=[{"role": "user", "content": prompt}],
                response_format=response_model,
                temperature=self.temperature,
            )
        except openai.BadRequestError as e:
            if "json_schema" not in str(e):
                raise
            self.logger.warning(
                "Model %s does not support json_schema; falling back to JSON mode", self.model
            )
            return self._generate_structured_json_mode(prompt, response_model)

        self.logger.info("Generated structured response with %d tokens", response.usage.total_tokens)
        if (parsed := response.choices[0].message.parsed) is not None:
            return parsed

        raise ValueError("Failed to parse structured response")

    def _generate_structured_json_mode(self, prompt: str, response_model: type[T]) -> T:
        schema = response_model.model_json_schema()
        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "Reply with a single JSON object conforming to this JSON Schema:\n"
                        f"{schema}"
                    ),
                },
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=self.temperature,
        )

        raw_output = response.choices[0].message.content
        if raw_output is None:
            raise ValueError("Groq returned an empty response")

        try:
            return response_model.model_validate_json(raw_output)
        except Exception as e:
            raise ValueError(
                f"Failed to parse structured response.\nOutput:\n{raw_output}\nError:\n{e}"
            ) from e
