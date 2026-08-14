from typing import Protocol, TypeVar, runtime_checkable

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


@runtime_checkable
class LLMService(Protocol):
    def generate_response(self, prompt: str) -> str:
        ...

    def generate_structured_response(self, prompt: str, response_model: type[T]) -> T:
        ...
