from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from benchmark_generator.application.api.dependencies import get_run_context, get_service
from benchmark_generator.application.api.schemas import (
    CreateRunRequest,
    PreviewSQLRequest,
    ResumeRunRequest,
    RunResponse,
    SetRunStageRequest,
)
from benchmark_generator.application.api.session_store import session_store
from benchmark_generator.persistence.db.postgres_connection import QueryExecutionError
from benchmark_generator.service import PipelineService, RunContext

router = APIRouter(prefix="/runs", tags=["runs"])


def _to_response(run) -> RunResponse:
    return RunResponse(
        id=run.id,
        dataset_id=run.dataset_id,
        label=run.label,
        stage=run.stage,
        created_at=run.created_at,
        updated_at=run.updated_at,
    )


@router.get("", response_model=list[RunResponse])
def list_runs(service: PipelineService = Depends(get_service)):
    return [_to_response(r) for r in service.list_runs()]


@router.post("", response_model=RunResponse, status_code=201)
def create_run(body: CreateRunRequest, service: PipelineService = Depends(get_service)):
    ctx = service.create_run(**body.model_dump())
    session_store.put(ctx)
    return _to_response(ctx.run)


@router.get("/{run_id}", response_model=RunResponse)
def get_run(run_id: str, service: PipelineService = Depends(get_service)):
    run = service.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"No run with id {run_id}")
    return _to_response(run)


@router.post("/{run_id}/resume", response_model=RunResponse)
def resume_run(
    run_id: str, body: ResumeRunRequest, service: PipelineService = Depends(get_service)
):
    """Reconnect to a persisted run — the API's analogue of the wizard's resume screen."""
    try:
        ctx = service.resume_run(run_id, db_password=body.db_password)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    session_store.put(ctx)
    return _to_response(ctx.run)


@router.patch("/{run_id}/stage", response_model=RunResponse)
def set_run_stage(
    run_id: str, body: SetRunStageRequest, service: PipelineService = Depends(get_service)
):
    """Record how far a run has progressed — clients call this as the user
    moves through the wizard, so a resumed session can land on the right step."""
    run = service.get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"No run with id {run_id}")
    service.set_run_stage(run_id, body.stage)
    return _to_response(service.get_run(run_id))


@router.delete("/{run_id}/connection", status_code=204)
def disconnect_run(run_id: str, ctx: RunContext = Depends(get_run_context)):
    """Drop the cached live context (connection + manager), freeing resources.

    The run's persisted state is untouched; it can be resumed again later.
    """
    session_store.drop(run_id)


# Long enough for an honest analytical query on a real database, short enough
# that a runaway one cannot hold the shared connection lock (and therefore any
# generation job on the same run) for minutes.
PREVIEW_TIMEOUT_MS = 15_000


@router.post("/{run_id}/preview")
def preview_sql(
    run_id: str, body: PreviewSQLRequest, ctx: RunContext = Depends(get_run_context)
) -> dict:
    """Run a query against the target database and return a capped preview.

    Read-only by convention (curation SQL is SELECT-shaped), capped at
    ``limit`` rows; the wizard uses this to let a curator sanity-check SQL
    before saving it, without pulling a full result set over HTTP.
    """
    sql = body.sql.strip().rstrip(";")
    if not sql:
        raise HTTPException(status_code=422, detail="No SQL to execute.")
    try:
        with ctx.db_connection.statement_timeout(PREVIEW_TIMEOUT_MS):
            rows = list(ctx.db_connection.fetch_all(
                f"SELECT * FROM ({sql}) AS __q LIMIT {body.limit + 1}"
            ))

            truncated = len(rows) > body.limit
            total = None
            if truncated:
                count_row = ctx.db_connection.fetch_one(
                    f"SELECT COUNT(*) AS total FROM ({sql}) AS __q"
                )
                total = count_row["total"] if count_row else None
    except QueryExecutionError as exc:
        # The connection recovers itself, so the next preview works; the
        # summary leads and the full text stays available for a details view.
        raise HTTPException(
            status_code=422,
            detail={"title": exc.summary, "message": str(exc), **exc.as_dict()},
        ) from exc
    except Exception as exc:  # noqa: BLE001 — surfaced as the query's own error
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {"rows": rows[: body.limit], "truncated": truncated, "total": total}
