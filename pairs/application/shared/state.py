from __future__ import annotations

from dataclasses import dataclass, field
import os
from pathlib import Path

from dotenv import load_dotenv

from pairs.persistence.persona_repository import PersonaRepository


load_dotenv()


def _default_output_dir() -> str:
    return os.getenv("PAIRS_OUTPUT_DIR", str(Path.cwd() / "output"))

def _find_project_root() -> Path:
    current = Path(__file__).resolve()
    for parent in current.parents:
        if (parent / "pyproject.toml").exists():
            return parent
    return Path.cwd()


PROJECT_ROOT = _find_project_root()

@dataclass
class AppState:
    # dataset + DB
    dataset_id: str = ""
    sql_path: str = ""
    doc_path: str = ""
    db_host: str = field(default_factory=lambda: os.getenv("PAIRS_DB_HOST", ""))
    db_port: str = field(default_factory=lambda: os.getenv("PAIRS_DB_PORT", ""))
    db_name: str = field(default_factory=lambda: os.getenv("PAIRS_DB_NAME", ""))
    db_user: str = field(default_factory=lambda: os.getenv("PAIRS_DB_USER", ""))
    db_password: str = field(default_factory=lambda: os.getenv("PAIRS_DB_PASSWORD", ""))
    output_dir: str = field(default_factory=_default_output_dir)

    # Initialised objects (populated after step 1)
    dataset: object = None          # pairs.domain.models.Dataset
    db_connection: object = None    # PostgresConnection
    manager: object = None          # BenchmarkManager

    # personas + difficulty config
    personas: list = field(default_factory=list)   # list[Persona]
    difficulties: dict = field(
        default_factory=lambda: {"simple": 2, "medium": 2, "hard": 2}
    )

    # Repositories
    sql_repo: object = None         # JSONSQLRepository
    benchmark_repo: object = None   # JSONBenchmarkRepository
    persona_repo: "PersonaRepository | None" = None
