from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from benchmark_generator.application.api.dependencies import get_run_context
from benchmark_generator.application.api.identifiers import parse_path_identifier
from benchmark_generator.application.api.schemas import QuestionResponse, UpdateQuestionRequest
from benchmark_generator.domain.exceptions import SQLValidationError
from benchmark_generator.domain.models import BenchmarkEntry, serialize_benchmark_identifier
from benchmark_generator.service import RunContext

router = APIRouter(prefix="/runs/{run_id}/questions", tags=["questions"])


def _to_response(q: BenchmarkEntry) -> QuestionResponse:
    return QuestionResponse(
        id=serialize_benchmark_identifier(q.id),
        parent_id=(
            serialize_benchmark_identifier(q.parent_id) if q.parent_id is not None else None
        ),
        dataset_id=q.dataset_id,
        question=q.question,
        difficulty=q.difficulty,
        sql=q.sql,
        persona=q.persona.role if q.persona else None,
        status=q.status.value,
        status_reason=q.status_reason,
    )


@router.get("", response_model=list[QuestionResponse])
def list_questions(ctx: RunContext = Depends(get_run_context)):
    return [_to_response(q) for q in ctx.manager.list_questions()]


@router.patch("/{question_id}", response_model=QuestionResponse)
def update_question(
    question_id: str,
    body: UpdateQuestionRequest,
    ctx: RunContext = Depends(get_run_context),
):
    """Update a question. SQL changes are always re-validated afterward.

    A rejected SQL is *not* rolled back — it is stored as given and the
    response reports the new status/status_reason, matching the wizard's
    "save then show the verdict" behaviour rather than refusing the edit.
    """
    entry_id = parse_path_identifier(question_id)
    fields = body.model_dump(exclude_unset=True)
    sql_changed = "sql" in fields
    try:
        ctx.manager.update_question_by_id(entry_id, enforce_valid=not sql_changed, **fields)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SQLValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if sql_changed:
        ctx.manager.revalidate_question(entry_id)

    ctx.manager.save_questions(ctx.benchmark_repo)
    return _to_response(ctx.manager.get_question_by_id(entry_id))


@router.delete("/{question_id}", status_code=204)
def delete_question(question_id: str, ctx: RunContext = Depends(get_run_context)):
    entry_id = parse_path_identifier(question_id)
    try:
        ctx.manager.delete_question_by_id(entry_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    ctx.manager.save_questions(ctx.benchmark_repo)
