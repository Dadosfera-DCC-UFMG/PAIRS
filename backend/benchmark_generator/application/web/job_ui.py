"""Shared UI for starting/polling background jobs (see application/api/jobs.py).

No dedicated auto-refresh package: while a job is active, the render call
sleeps briefly and triggers ``st.rerun()`` — the standard Streamlit polling
pattern. The job id is kept in ``AppState.active_jobs`` so it survives
navigating to another wizard step and back.
"""

from __future__ import annotations

import time

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client

_POLL_INTERVAL_SECONDS = 1.5


def start_job(state: AppState, kind: str, job: dict) -> None:
    state.active_jobs[kind] = job["id"]


def render_job_progress(state: AppState, kind: str, label: str) -> dict | None:
    """Render progress for an in-flight job of `kind`, auto-refreshing.

    :return: the finished job (status succeeded/failed) once it completes;
        ``None`` while it's still running (this call does not return in that
        case — it reruns the script) or when no job of this kind is active.
    """
    job_id = state.active_jobs.get(kind)
    if not job_id:
        return None

    client = get_client()
    try:
        job = client.get_job(state.run_id, job_id)
    except APIError as exc:
        st.error(f"Não foi possível consultar o job: {exc.message}")
        state.active_jobs.pop(kind, None)
        return None

    if job["status"] in ("succeeded", "failed"):
        state.active_jobs.pop(kind, None)
        return job

    with st.container(border=True):
        st.markdown(f"#### {label}")
        total = job.get("progress_total") or 0
        done = job.get("progress_done") or 0
        if total:
            st.progress(done / total, text=f"{done}/{total}")
        else:
            st.progress(0, text="Processando…")

    time.sleep(_POLL_INTERVAL_SECONDS)
    st.rerun()
    return None
