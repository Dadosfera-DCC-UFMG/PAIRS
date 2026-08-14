from logging import getLogger

import requests

from benchmark_generator.llm.providers.base import LLMService, T


class OllamaService(LLMService):
    def __init__(
        self,
        model: str,
        base_url: str = "http://localhost:11434",
        timeout: int = 300,
    ):
        self.model = model
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.logger = getLogger("OllamaService")

    def generate_response(self, prompt: str) -> str:
        data = self._generate(prompt)
        return data["response"]

    def generate_structured_response(self, prompt: str, response_model: type[T]) -> T:
        data = self._generate(prompt, response_format=response_model.model_json_schema())

        raw_output = data.get("response")
        if raw_output is None:
            raise RuntimeError("Resposta inesperada da API do Ollama.")

        try:
            return response_model.model_validate_json(raw_output)
        except Exception as e:
            raise RuntimeError(
                f"Falha ao validar JSON retornado.\nOutput:\n{raw_output}\nErro:\n{e}"
            )

    def _generate(self, prompt: str, response_format: dict | None = None) -> dict:
        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
        }
        if response_format is not None:
            payload["format"] = response_format

        response = requests.post(
            f"{self.base_url}/api/generate",
            json=payload,
            timeout=self.timeout,
        )
        response.raise_for_status()
        return response.json()
