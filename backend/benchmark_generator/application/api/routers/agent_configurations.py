from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, HTTPException

from benchmark_generator.application.api.dependencies import get_run_context, get_service
from benchmark_generator.application.api.jobs import job_store
from benchmark_generator.application.api.schemas import (
    AgentConfigurationCreateRequest,
    AgentConfigurationUpdateRequest,
    AgentConfigurationValidateRequest,
    ApplyAgentConfigurationRequest,
)
from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.credentials.environment import EnvironmentCredentialResolver
from benchmark_generator.llm.providers.registry import provider_catalog
from benchmark_generator.service import PipelineService, RunContext

router = APIRouter(tags=["agent-configurations"])

_ROLE_LABELS = {
    AgentRole.SQL_DESIGNER: ("Criação de SQL", "Gera as consultas iniciais do benchmark."),
    AgentRole.SQL_REPAIRER: ("Correção de SQL", "Corrige consultas que falham na validação."),
    AgentRole.PERSONA_WRITER: ("Criação de personas", "Escreve perguntas a partir de personas."),
    AgentRole.QUESTION_DESIGNER: ("Criação de perguntas", "Transforma SQL aprovado em pergunta."),
    AgentRole.SQL_ALIGNER: ("Alinhamento SQL", "Reescreve SQL para manter a intenção da pergunta."),
    AgentRole.QUESTION_TO_SQL: ("Pergunta para SQL", "Produz SQL a partir de linguagem natural."),
    AgentRole.PARAPHRASER: ("Paráfrases", "Cria variações naturais de uma pergunta."),
}
_ROLE_ORDER = (
    AgentRole.SQL_DESIGNER,
    AgentRole.SQL_REPAIRER,
    AgentRole.QUESTION_DESIGNER,
    AgentRole.PERSONA_WRITER,
    AgentRole.QUESTION_TO_SQL,
    AgentRole.SQL_ALIGNER,
    AgentRole.PARAPHRASER,
)


@router.get("/agent-config/catalog")
def get_agent_catalog() -> dict:
    return {
        "providers": provider_catalog(),
        "credentials": EnvironmentCredentialResolver().statuses(),
        "roles": [
            {
                "id": role.value,
                "label": _ROLE_LABELS[role][0],
                "description": _ROLE_LABELS[role][1],
            }
            for role in _ROLE_ORDER
        ],
    }


@router.get("/agent-configurations")
def list_configurations(service: PipelineService = Depends(get_service)) -> list[dict]:
    return [asdict(item) for item in service.agent_configurations.repository.list()]


@router.post("/agent-configurations", status_code=201)
def create_configuration(
    body: AgentConfigurationCreateRequest,
    service: PipelineService = Depends(get_service),
) -> dict:
    repo = service.agent_configurations.repository
    source_content = body.content
    if source_content is None:
        # A new configuration starts as a copy of the default one, so the user
        # edits something working rather than an empty document.
        base = repo.default()
        if base is None:
            raise HTTPException(status_code=409, detail="Nenhuma configuração base disponível.")
        source_content = base.content
    validation = service.agent_configurations.validate(source_content)
    if not validation["valid"]:
        raise HTTPException(status_code=422, detail=validation)
    created = repo.create(
        body.name,
        body.description,
        content=validation["content"],
        is_default=body.is_default,
    )
    return asdict(created)


@router.get("/agent-configurations/{configuration_id}")
def get_configuration(
    configuration_id: str, service: PipelineService = Depends(get_service)
) -> dict:
    config = service.agent_configurations.repository.get(configuration_id)
    if config is None:
        raise HTTPException(status_code=404, detail="Configuração não encontrada.")
    return asdict(config)


@router.patch("/agent-configurations/{configuration_id}")
def update_configuration(
    configuration_id: str,
    body: AgentConfigurationUpdateRequest,
    service: PipelineService = Depends(get_service),
) -> dict:
    payload = body.model_dump(exclude_unset=True)
    if "content" in payload and payload["content"] is not None:
        validation = service.agent_configurations.validate(payload["content"])
        if not validation["valid"]:
            raise HTTPException(status_code=422, detail=validation)
        payload["content"] = validation["content"]
    try:
        updated = service.agent_configurations.repository.update(configuration_id, **payload)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Configuração não encontrada.") from exc
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return asdict(updated)


@router.delete("/agent-configurations/{configuration_id}", status_code=204)
def archive_configuration(
    configuration_id: str, service: PipelineService = Depends(get_service)
) -> None:
    try:
        service.agent_configurations.repository.archive(configuration_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Configuração não encontrada.") from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/agent-configurations/{configuration_id}/validate")
def validate_configuration(
    configuration_id: str,
    body: AgentConfigurationValidateRequest,
    service: PipelineService = Depends(get_service),
) -> dict:
    if service.agent_configurations.repository.get(configuration_id) is None:
        raise HTTPException(status_code=404, detail="Configuração não encontrada.")
    return service.agent_configurations.validate(body.content)


@router.post("/agent-configurations/{configuration_id}/duplicate", status_code=201)
def duplicate_configuration(
    configuration_id: str,
    service: PipelineService = Depends(get_service),
) -> dict:
    repo = service.agent_configurations.repository
    source = repo.get(configuration_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Configuração não encontrada.")
    created = repo.create(
        f"Cópia de {source.name}", source.description, content=source.content
    )
    return asdict(created)


@router.get("/runs/{run_id}/agent-configuration")
def get_run_agent_configuration(
    run_id: str, service: PipelineService = Depends(get_service)
) -> dict:
    if service.get_run(run_id) is None:
        raise HTTPException(status_code=404, detail="Sessão não encontrada.")
    return asdict(service.agent_configurations.for_run(run_id))


@router.put("/runs/{run_id}/agent-configuration")
def apply_run_agent_configuration(
    run_id: str,
    body: ApplyAgentConfigurationRequest,
    ctx: RunContext = Depends(get_run_context),
    service: PipelineService = Depends(get_service),
) -> dict:
    if job_store.has_active_for_run(run_id):
        raise HTTPException(
            status_code=409,
            detail=(
                "A configuração não pode ser alterada enquanto há uma geração "
                "em execução. Aguarde a conclusão do job e tente novamente."
            ),
        )
    try:
        rebuilt = service.apply_agent_configuration(ctx, body.configuration_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    session_store.put(rebuilt)
    return asdict(service.agent_configurations.for_run(run_id))
