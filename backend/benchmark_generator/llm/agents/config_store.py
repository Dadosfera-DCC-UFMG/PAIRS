"""API-facing storage for reusable agent configurations.

A configuration holds one content document, edited in place. There is no
revision history and no per-run snapshot: a run points at a configuration and
reads whatever it currently contains.

Secrets never enter this store. A model profile contains only a logical
``credential_ref``; resolving that reference remains a runtime concern.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.providers.registry import available_providers
from benchmark_generator.llm.credentials.environment import EnvironmentCredentialResolver
from benchmark_generator.persistence.sqlite.database import SQLiteDatabase


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex}"


def configuration_to_mapping(config: AgentConfiguration) -> dict[str, Any]:
    return {
        "default_model_profile": config.default_model_profile,
        "model_profiles": {
            name: asdict(profile) for name, profile in config.model_profiles.items()
        },
        "agents": {
            name: {
                **asdict(agent),
                "name": None,
                "role": agent.role.value,
                "fallback_agents": list(agent.fallback_agents),
                "tags": sorted(agent.tags),
            }
            for name, agent in config.agents.items()
        },
        "routing": {
            "static_assignments": {
                role.value: agent_name
                for role, agent_name in config.static_assignments.items()
            }
        },
        "prompts": {
            "prompts_dir": config.prompts_dir,
            "locale": config.locale,
        },
    }


def normalize_content(content: dict[str, Any]) -> dict[str, Any]:
    """Round-trip through the domain parser and return stable JSON content."""
    config = AgentConfiguration.from_mapping(content)
    AgentCatalog(config).validate()
    missing_roles = sorted(
        role.value for role in AgentRole if role not in config.static_assignments
    )
    if missing_roles:
        raise ValueError(
            "Papéis sem agente atribuído: " + ", ".join(missing_roles)
        )
    supported = set(available_providers())
    unknown = sorted(
        {
            profile.provider
            for profile in config.model_profiles.values()
            if profile.provider.lower() not in supported
        }
    )
    if unknown:
        raise ValueError("Providers desconhecidos: " + ", ".join(unknown))
    normalized = configuration_to_mapping(config)
    for fields in normalized["agents"].values():
        fields.pop("name", None)
    return normalized


@dataclass(frozen=True)
class StoredAgentConfiguration:
    id: str
    name: str
    description: str | None
    owner_id: str | None
    is_default: bool
    archived_at: str | None
    content: dict[str, Any]
    created_at: str
    updated_at: str


class SQLiteAgentConfigurationRepository:
    def __init__(self, db: str | Path | SQLiteDatabase):
        self._db = db if isinstance(db, SQLiteDatabase) else SQLiteDatabase(db)

    def list(self, *, include_archived: bool = False) -> list[StoredAgentConfiguration]:
        where = "" if include_archived else "WHERE archived_at IS NULL"
        conn = self._db.connect()
        try:
            rows = conn.execute(
                f"""
                SELECT * FROM agent_configuration
                {where}
                ORDER BY is_default DESC, updated_at DESC
                """
            ).fetchall()
        finally:
            conn.close()
        return [self._to_config(row) for row in rows]

    def get(self, configuration_id: str) -> StoredAgentConfiguration | None:
        conn = self._db.connect()
        try:
            row = conn.execute(
                "SELECT * FROM agent_configuration WHERE id = ?",
                (configuration_id,),
            ).fetchone()
        finally:
            conn.close()
        return self._to_config(row) if row else None

    def default(self) -> StoredAgentConfiguration | None:
        conn = self._db.connect()
        try:
            row = conn.execute(
                "SELECT * FROM agent_configuration "
                "WHERE is_default = 1 AND archived_at IS NULL LIMIT 1"
            ).fetchone()
        finally:
            conn.close()
        return self._to_config(row) if row else None

    def create(
        self,
        name: str,
        description: str | None = None,
        *,
        content: dict[str, Any],
        is_default: bool = False,
    ) -> StoredAgentConfiguration:
        normalized = normalize_content(content)
        config_id = _id("cfg")
        timestamp = _now()
        conn = self._db.connect()
        try:
            with conn:
                if is_default:
                    conn.execute("UPDATE agent_configuration SET is_default = 0")
                conn.execute(
                    """
                    INSERT INTO agent_configuration
                    (id, name, description, owner_id, is_default, content,
                     created_at, updated_at)
                    VALUES (?, ?, ?, NULL, ?, ?, ?, ?)
                    """,
                    (
                        config_id,
                        name,
                        description,
                        int(is_default),
                        json.dumps(normalized, sort_keys=True),
                        timestamp,
                        timestamp,
                    ),
                )
        finally:
            conn.close()
        return self.get(config_id)  # type: ignore[return-value]

    def update(
        self,
        configuration_id: str,
        *,
        name: str | None = None,
        description: str | None = None,
        is_default: bool | None = None,
        content: dict[str, Any] | None = None,
    ) -> StoredAgentConfiguration:
        current = self.get(configuration_id)
        if current is None:
            raise KeyError(configuration_id)
        normalized = normalize_content(content) if content is not None else current.content
        conn = self._db.connect()
        try:
            with conn:
                if is_default:
                    conn.execute("UPDATE agent_configuration SET is_default = 0")
                conn.execute(
                    """
                    UPDATE agent_configuration
                    SET name = ?, description = ?, is_default = ?, content = ?,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (
                        name if name is not None else current.name,
                        description if description is not None else current.description,
                        int(is_default if is_default is not None else current.is_default),
                        json.dumps(normalized, sort_keys=True),
                        _now(),
                        configuration_id,
                    ),
                )
        finally:
            conn.close()
        return self.get(configuration_id)  # type: ignore[return-value]

    def archive(self, configuration_id: str) -> None:
        current = self.get(configuration_id)
        if current is None:
            raise KeyError(configuration_id)
        if current.is_default:
            raise ValueError("A configuração padrão não pode ser arquivada.")
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "UPDATE agent_configuration SET archived_at = ?, updated_at = ? WHERE id = ?",
                    (_now(), _now(), configuration_id),
                )
        finally:
            conn.close()

    def set_for_run(self, run_id: str, configuration_id: str) -> None:
        conn = self._db.connect()
        try:
            with conn:
                conn.execute(
                    "UPDATE run SET agent_configuration_id = ?, updated_at = ? WHERE id = ?",
                    (configuration_id, _now(), run_id),
                )
        finally:
            conn.close()

    def for_run(self, run_id: str) -> StoredAgentConfiguration | None:
        conn = self._db.connect()
        try:
            row = conn.execute(
                """
                SELECT c.* FROM run r
                JOIN agent_configuration c ON c.id = r.agent_configuration_id
                WHERE r.id = ?
                """,
                (run_id,),
            ).fetchone()
        finally:
            conn.close()
        return self._to_config(row) if row else None

    @staticmethod
    def _to_config(row) -> StoredAgentConfiguration:
        return StoredAgentConfiguration(
            id=row["id"],
            name=row["name"],
            description=row["description"],
            owner_id=row["owner_id"],
            is_default=bool(row["is_default"]),
            archived_at=row["archived_at"],
            content=json.loads(row["content"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


class AgentConfigurationService:
    def __init__(
        self,
        repository: SQLiteAgentConfigurationRepository,
        *,
        bootstrap_path: str | Path | None = None,
    ):
        self.repository = repository
        self.bootstrap_path = Path(bootstrap_path) if bootstrap_path else None

    def bootstrap(self) -> StoredAgentConfiguration:
        current = self.repository.default()
        if current is not None:
            return current
        config = AgentConfiguration.load(self.bootstrap_path)
        return self.repository.create(
            "Padrão",
            "Configuração inicial importada de agents_config.yaml.",
            content=configuration_to_mapping(config),
            is_default=True,
        )

    def for_run(
        self, run_id: str, configuration_id: str | None = None
    ) -> StoredAgentConfiguration:
        """The configuration a run uses, assigning one on first access."""
        if configuration_id is None:
            existing = self.repository.for_run(run_id)
            if existing is not None:
                return existing
        target = (
            self.repository.get(configuration_id)
            if configuration_id
            else self.repository.default()
        )
        if target is None:
            if configuration_id:
                raise KeyError(configuration_id)
            target = self.bootstrap()
        self.repository.set_for_run(run_id, target.id)
        return target

    def validate(self, content: dict[str, Any]) -> dict[str, Any]:
        try:
            normalized = normalize_content(content)
        except (ValueError, KeyError, TypeError) as exc:
            return {
                "valid": False,
                "errors": [{"code": "invalid_configuration", "path": "", "message": str(exc)}],
                "warnings": [],
            }
        used = {agent["model_profile"] for agent in normalized["agents"].values()}
        warnings = [
            {
                "code": "unused_profile",
                "path": f"model_profiles.{name}",
                "message": f"O profile {name} não é usado por nenhum agente.",
            }
            for name in normalized["model_profiles"]
            if name not in used
        ]
        credential_status = {
            item["ref"]: item["status"]
            for item in EnvironmentCredentialResolver().statuses()
        }
        errors = []
        for name, profile in normalized["model_profiles"].items():
            credential_ref = profile.get("credential_ref") or {
                "openai": "openai_default",
                "groq": "groq_default",
            }.get(profile["provider"])
            if not credential_ref:
                continue
            status = credential_status.get(credential_ref)
            if status is None:
                errors.append(
                    {
                        "code": "unknown_credential_reference",
                        "path": f"model_profiles.{name}.credential_ref",
                        "message": (
                            f"A referência de credencial {credential_ref} não existe "
                            "neste servidor."
                        ),
                    }
                )
            elif status == "missing":
                warnings.append(
                    {
                        "code": "credential_missing",
                        "path": f"model_profiles.{name}.credential_ref",
                        "message": (
                            f"A credencial {credential_ref} está ausente no servidor. "
                            "A configuração pode ser salva, mas não executará até "
                            "a credencial ser configurada."
                        ),
                    }
                )
        return {
            "valid": not errors,
            "errors": errors,
            "warnings": warnings,
            "content": normalized,
        }
