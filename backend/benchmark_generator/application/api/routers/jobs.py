"""Background-job endpoints for the API's heavy, LLM-driven generation steps.

Each POST starts a job on a background thread and returns immediately with
its id (202 Accepted); the client polls GET .../jobs/{job_id} for progress
and, on success, the result. See application/api/jobs.py for the execution
model and its current single-process limitation.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from benchmark_generator.application.api.dependencies import get_run_context
from benchmark_generator.application.api.jobs import Job, JobPhase, job_store
from benchmark_generator.application.api.schemas import (
    GenerateParaphrasesRequest,
    GenerateQuestionsRequest,
    GenerateSQLRequest,
    JobResponse,
)
from benchmark_generator.domain.models import Persona
from benchmark_generator.service import RunContext

router = APIRouter(prefix="/runs/{run_id}/jobs", tags=["jobs"])


def _to_response(job: Job) -> JobResponse:
    return JobResponse(
        id=job.id,
        run_id=job.run_id,
        kind=job.kind,
        status=job.status.value,
        phase=job.phase.value,
        progress_done=job.progress_done,
        progress_total=job.progress_total,
        result=job.result,
        error=job.error,
        created_at=job.created_at,
        updated_at=job.updated_at,
        agent_configuration_id=job.agent_configuration_id,
        agent_configuration_name=job.agent_configuration_name,
    )


_KIND_LABELS = {
    "sql_generation": "geração de SQL",
    "question_generation": "geração de perguntas",
    "paraphrase_generation": "geração de paráfrases",
}


def _reject_if_busy(run_id: str) -> None:
    """Refuse to start a second generation while one is already in flight.

    Every generation rewrites a whole collection through the same RunContext
    (``save_sql_queries`` / ``save_questions``), so two concurrent jobs race on
    the same rows and the loser's work is silently dropped. The 409 carries the
    running job's id so the client can attach to it rather than just failing.
    """
    active = job_store.active_for_run(run_id)
    if active is None:
        return
    label = _KIND_LABELS.get(active.kind, active.kind)
    raise HTTPException(
        status_code=409,
        detail={
            "message": (
                f"Já existe uma {label} em execução para esta sessão. "
                "Aguarde a conclusão antes de iniciar outra."
            ),
            "job_id": active.id,
            "kind": active.kind,
        },
    )


@router.get("", response_model=list[JobResponse])
def list_jobs(run_id: str):
    return [_to_response(j) for j in job_store.list_for_run(run_id)]


@router.get("/{job_id}", response_model=JobResponse)
def get_job(run_id: str, job_id: str):
    job = job_store.get(job_id)
    if job is None or job.run_id != run_id:
        raise HTTPException(status_code=404, detail=f"No job {job_id} for run {run_id}")
    return _to_response(job)


@router.post("/sql-generation", response_model=JobResponse, status_code=202)
def start_sql_generation(
    run_id: str, body: GenerateSQLRequest, ctx: RunContext = Depends(get_run_context)
):
    """Generate the initial batch of SQL queries for the dataset (wizard step 2)."""
    _reject_if_busy(run_id)
    if body.num_queries is None and body.difficulties is None:
        raise HTTPException(
            status_code=422, detail="Either num_queries or difficulties must be provided"
        )

    def run(job: Job) -> dict:
        before_count = len(ctx.manager.list_sql_queries())
        job_store.report_phase(job, JobPhase.GENERATING)
        ctx.manager.generate_initial_sql_queries(
            dataset=ctx.dataset,
            num_queries=body.num_queries,
            difficulties=body.difficulties,
            append=body.append,
            on_progress=lambda done, total: job_store.report_progress(
                job,
                done,
                total,
                phase=JobPhase.VALIDATING,
            ),
        )
        job_store.report_phase(job, JobPhase.SAVING)
        ctx.manager.save_sql_queries(ctx.sql_repo)
        sqls = ctx.manager.list_sql_queries()
        generated = len(sqls) - before_count if body.append else len(sqls)
        generated = max(0, generated)
        new_sqls = sqls[-generated:] if generated else []
        return {
            "generated": generated,
            "approved": sum(1 for s in new_sqls if s.status.value != "rejected"),
        }

    job = job_store.submit(
        run_id,
        "sql_generation",
        run,
        agent_configuration_id=ctx.agent_configuration_id,
        agent_configuration_name=ctx.agent_configuration_name,
    )
    return _to_response(job)


@router.post("/question-generation", response_model=JobResponse, status_code=202)
def start_question_generation(
    run_id: str, body: GenerateQuestionsRequest, ctx: RunContext = Depends(get_run_context)
):
    """Generate persona-driven questions from the approved SQL (wizard step 4)."""
    _reject_if_busy(run_id)
    personas: list[Persona]
    if body.personas is not None:
        personas = [Persona(role=p.role, description=p.description) for p in body.personas]
    else:
        personas = ctx.personas

    if not personas:
        raise HTTPException(
            status_code=422,
            detail="No personas available — pass some, or persist them for this run first.",
        )

    approved_sqls = ctx.manager.list_sql_queries(include_rejected=False)
    if not approved_sqls:
        raise HTTPException(status_code=422, detail="No approved SQL to generate questions from.")

    def run(job: Job) -> dict:
        job_store.report_phase(job, JobPhase.GENERATING)
        new_entries = ctx.manager.generate_questions_by_persona(
            generated_sqls=approved_sqls,
            personas=personas,
            validate_sql_queries=body.validate_sql_queries,
            on_progress=lambda done, total: job_store.report_progress(
                job,
                done,
                total,
                phase=JobPhase.VALIDATING,
            ),
        )
        job_store.report_phase(job, JobPhase.SAVING)
        ctx.manager.save_questions(ctx.benchmark_repo)
        return {"generated": len(new_entries)}

    job = job_store.submit(
        run_id,
        "question_generation",
        run,
        agent_configuration_id=ctx.agent_configuration_id,
        agent_configuration_name=ctx.agent_configuration_name,
    )
    return _to_response(job)


@router.post("/paraphrase-generation", response_model=JobResponse, status_code=202)
def start_paraphrase_generation(
    run_id: str, body: GenerateParaphrasesRequest, ctx: RunContext = Depends(get_run_context)
):
    """Paraphrase every original (non-paraphrase) question (wizard step 5)."""
    _reject_if_busy(run_id)
    parents = [
        i for i, q in enumerate(ctx.manager.list_questions()) if q.parent_id is None
    ]
    if not parents:
        raise HTTPException(status_code=422, detail="No questions to paraphrase.")

    def run(job: Job) -> dict:
        job_store.report_phase(job, JobPhase.GENERATING)
        new_entries = ctx.manager.paraphrase_questions(
            parents,
            num_paraphrases=body.num_paraphrases,
            on_progress=lambda done, total: job_store.report_progress(
                job,
                done,
                total,
                phase=JobPhase.GENERATING,
            ),
        )
        job_store.report_phase(job, JobPhase.SAVING)
        ctx.manager.save_questions(ctx.benchmark_repo)
        return {"generated": len(new_entries)}

    job = job_store.submit(
        run_id,
        "paraphrase_generation",
        run,
        agent_configuration_id=ctx.agent_configuration_id,
        agent_configuration_name=ctx.agent_configuration_name,
    )
    return _to_response(job)
