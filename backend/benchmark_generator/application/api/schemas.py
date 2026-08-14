"""Request/response DTOs for the HTTP API.

Kept separate from the domain models: these shapes are the wire contract and
are free to diverge from internal representation (e.g. status as plain str).
"""

from __future__ import annotations

from pydantic import BaseModel, Field

from benchmark_generator.domain.models import QuestionDifficulty
from benchmark_generator.domain.run import RunStage


class CreateRunRequest(BaseModel):
    dataset_id: str
    ddl: str
    documentation: str | None = None
    db_host: str
    db_port: int
    db_name: str
    db_user: str
    db_password: str
    sql_dialect: str = "postgres"
    label: str | None = None
    agent_configuration_id: str | None = None


class ResumeRunRequest(BaseModel):
    db_password: str


class SetRunStageRequest(BaseModel):
    stage: RunStage


class RunResponse(BaseModel):
    id: str
    dataset_id: str
    label: str | None
    stage: RunStage
    created_at: str
    updated_at: str


class AgentConfigurationCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    content: dict | None = None
    is_default: bool = False


class AgentConfigurationUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    is_default: bool | None = None
    content: dict | None = None


class AgentConfigurationValidateRequest(BaseModel):
    content: dict


class ApplyAgentConfigurationRequest(BaseModel):
    configuration_id: str


class QuestionResponse(BaseModel):
    id: str | int
    parent_id: str | int | None
    dataset_id: str
    question: str
    difficulty: str
    sql: str | None
    persona: str | None
    status: str
    status_reason: str | None


class UpdateQuestionRequest(BaseModel):
    question: str | None = None
    difficulty: QuestionDifficulty | None = None
    sql: str | None = None
    evidence: str | None = None


class SQLResponse(BaseModel):
    id: str
    sql: str
    dialect: str
    description: str
    difficulty: str
    tables: list[str]
    status: str
    status_reason: str | None


class UpdateSQLRequest(BaseModel):
    sql: str | None = None
    description: str | None = None


class GenerateSQLRequest(BaseModel):
    num_queries: int | None = None
    difficulties: dict[QuestionDifficulty, int] | None = None
    append: bool = False


class PersonaDTO(BaseModel):
    role: str
    description: str


class GenerateQuestionsRequest(BaseModel):
    """personas defaults to whatever is persisted for the run when omitted."""

    personas: list[PersonaDTO] | None = None
    validate_sql_queries: bool = False


class GenerateParaphrasesRequest(BaseModel):
    num_paraphrases: int = 3


class PersonaResponse(BaseModel):
    role: str
    description: str


class SavePersonasRequest(BaseModel):
    personas: list[PersonaDTO]


class PreviewSQLRequest(BaseModel):
    sql: str
    # Bounded: the rows are serialised into a JSON response and rendered in a
    # preview table, and the value is interpolated into the LIMIT clause.
    limit: int = Field(default=20, ge=1, le=200)


class JobResponse(BaseModel):
    id: str
    run_id: str
    kind: str
    status: str
    phase: str
    progress_done: int
    progress_total: int
    result: dict | None
    error: str | None
    created_at: str
    updated_at: str
    agent_configuration_id: str | None = None
    agent_configuration_name: str | None = None
