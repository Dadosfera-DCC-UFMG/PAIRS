from __future__ import annotations

from fastapi import APIRouter, Depends

from benchmark_generator.application.api.dependencies import get_run_context
from benchmark_generator.application.api.schemas import PersonaResponse, SavePersonasRequest
from benchmark_generator.domain.models import Persona
from benchmark_generator.service import RunContext

router = APIRouter(prefix="/runs/{run_id}/personas", tags=["personas"])


@router.get("", response_model=list[PersonaResponse])
def list_personas(ctx: RunContext = Depends(get_run_context)):
    return [PersonaResponse(role=p.role, description=p.description) for p in ctx.personas]


@router.put("", response_model=list[PersonaResponse])
def save_personas(body: SavePersonasRequest, ctx: RunContext = Depends(get_run_context)):
    """Replace the run's persona set. Whole-collection PUT — same contract as
    PersonaRepository.save (list in, list out), no id-based addressing needed:
    personas are few and edited as a group in the wizard."""
    personas = [Persona(role=p.role, description=p.description) for p in body.personas]
    ctx.persona_repo.save(personas)
    ctx.personas = personas
    return [PersonaResponse(role=p.role, description=p.description) for p in personas]
