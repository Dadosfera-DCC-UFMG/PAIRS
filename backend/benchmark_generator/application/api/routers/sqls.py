from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from benchmark_generator.application.api.dependencies import get_run_context
from benchmark_generator.application.api.schemas import SQLResponse, UpdateSQLRequest
from benchmark_generator.domain.exceptions import SQLValidationError
from benchmark_generator.domain.models import DetailedSQL
from benchmark_generator.service import RunContext

router = APIRouter(prefix="/runs/{run_id}/sqls", tags=["sqls"])


def _to_response(s: DetailedSQL) -> SQLResponse:
    return SQLResponse(
        id=s.id,
        sql=s.sql,
        dialect=s.dialect,
        description=s.description,
        difficulty=s.difficulty,
        tables=s.tables,
        status=s.status.value,
        status_reason=s.status_reason,
    )


@router.get("", response_model=list[SQLResponse])
def list_sqls(include_rejected: bool = True, ctx: RunContext = Depends(get_run_context)):
    return [
        _to_response(s) for s in ctx.manager.list_sql_queries(include_rejected=include_rejected)
    ]


@router.patch("/{sql_id}", response_model=SQLResponse)
def update_sql(
    sql_id: str, body: UpdateSQLRequest, ctx: RunContext = Depends(get_run_context)
):
    """Update a SQL query. SQL changes are always re-validated afterward and
    the curation status follows the outcome — see revalidate_sql_query."""
    fields = body.model_dump(exclude_unset=True)
    sql_changed = "sql" in fields
    try:
        ctx.manager.update_sql_query_by_id(sql_id, enforce_valid=not sql_changed, **fields)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except SQLValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if sql_changed:
        ctx.manager.revalidate_sql_query(sql_id)

    ctx.manager.save_sql_queries(ctx.sql_repo)
    return _to_response(ctx.manager.get_sql_query_by_id(sql_id))


@router.delete("/{sql_id}", status_code=204)
def delete_sql(sql_id: str, ctx: RunContext = Depends(get_run_context)):
    try:
        ctx.manager.delete_sql_query_by_id(sql_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    ctx.manager.save_sql_queries(ctx.sql_repo)
