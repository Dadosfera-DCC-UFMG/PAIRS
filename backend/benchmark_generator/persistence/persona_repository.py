from pathlib import Path
from typing import Protocol
import json
import logging

from pydantic import BaseModel

from benchmark_generator.domain.models import Persona


class PersonaRepository(Protocol):
    def load(self) -> list[Persona]: ...

    def save(self, personas: list[Persona]) -> None: ...


class JSONPersonaRepository(PersonaRepository):
    class PersonaDTO(BaseModel):
        role: str
        description: str

    def __init__(self, file_path: str | Path):
        self._path = Path(file_path)
        self.logger = logging.getLogger("JSONPersonaRepository")

    def load(self) -> list[Persona]:
        if not self._path.exists():
            return []
        try:
            data = json.loads(self._path.read_text(encoding="utf-8"))
            return [Persona(**item) for item in data]
        except Exception as exc:
            self.logger.error(f"Failed to load personas from {self._path}: {exc}")
            return []

    def save(self, personas: list[Persona]) -> None:
        try:
            data = [self.PersonaDTO(role=p.role, description=p.description).model_dump() for p in personas]
            self._path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        except Exception as exc:
            self.logger.error(f"Failed to save personas to {self._path}: {exc}")