"""Web UI (Streamlit) for the benchmark generation pipeline.

Pure client of the REST API (application/api) — see api_client.py. No
domain/service/persistence imports below this package.
"""

from __future__ import annotations

from typing import Callable

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client
from benchmark_generator.application.web.local_storage import redirect_to_saved_run_id
from benchmark_generator.application.web.steps import step1, step2, step3, step4, step5
from benchmark_generator.application.web import agent_config_ui

_STAGE_BY_STEP = {
    1: "setup",
    2: "sql_generation",
    3: "sql_review",
    4: "questions",
    5: "paraphrase",
}


def _init_state() -> AppState:
    if "app_state" not in st.session_state:
        st.session_state.app_state = AppState()
    if "ui_step" not in st.session_state:
        st.session_state.ui_step = 1

    state = st.session_state.app_state

    if state.run_id is None:
        url_run = st.query_params.get("run")
        if url_run:
            state.run_id = url_run
        elif not st.session_state.get("_tried_local_storage_restore"):
            # One attempt per browser session: if localStorage remembers a run
            # and the URL doesn't, redirect to pick it up next load.
            redirect_to_saved_run_id()
            st.session_state["_tried_local_storage_restore"] = True

    return state


def render() -> None:
    st.set_page_config(page_title="PAIRS – Geração de Benchmark", layout="wide")
    st.title("PAIRS – Geração de Benchmark")

    state = _init_state()
    _render_sidebar(state)
    if st.session_state.get("app_view") == "agents":
        agent_config_ui.render(state)
        return

    step = st.session_state.ui_step
    steps: dict[int, Callable[[AppState], None]] = {
        1: step1.render,
        2: step2.render,
        3: step3.render,
        4: step4.render,
        5: step5.render,
    }

    if step in steps:
        steps[step](state)

    _sync_run_stage(state, step)


def _render_sidebar(state: AppState) -> None:
    with st.sidebar:
        st.session_state.app_view = st.radio(
            "Área",
            options=["pipeline", "agents"],
            format_func=lambda value: (
                "Pipeline" if value == "pipeline" else "Configurações de agentes"
            ),
            label_visibility="collapsed",
        )
        st.divider()
        if not state.run_id:
            st.caption("Nenhuma sessão ativa.")
            return

        st.caption(f"Sessão `{state.run_id[:8]}…`")
        if state.run:
            st.caption(f"Etapa registrada: {state.run.get('stage', '—')}")

        with st.expander("Jobs desta sessão"):
            _render_jobs_panel(state)


def _render_jobs_panel(state: AppState) -> None:
    client = get_client()
    try:
        jobs = client.list_jobs(state.run_id)
    except APIError as exc:
        st.caption(f"Não foi possível listar jobs: {exc.message}")
        return

    if not jobs:
        st.caption("Nenhum job iniciado ainda.")
        return

    kind_labels = {
        "sql_generation": "Geração de SQLs",
        "question_generation": "Geração de perguntas",
        "paraphrase_generation": "Geração de paráfrases",
    }
    status_labels = {
        "pending": "aguardando",
        "running": "em execução",
        "succeeded": "concluído",
        "failed": "falhou",
    }
    for job in sorted(jobs, key=lambda j: j["created_at"], reverse=True):
        label = kind_labels.get(job["kind"], job["kind"])
        status = status_labels.get(job["status"], job["status"])
        st.caption(f"{label} — {status}")
        if job["status"] == "failed" and job.get("error"):
            st.caption(f"　{job['error']}")


def _sync_run_stage(state: AppState, step: int) -> None:
    """Best-effort: record the session's wizard position so a resumed run
    lands on the right step. Never blocks the UI if it fails.

    Only syncs once the run is actually connected: step 1 is also where a
    resumed session sits *before* the password is submitted (ui_step still
    defaults to 1 in a fresh browser session), so syncing unconditionally
    would stomp an already-persisted later stage back to "setup" before
    resume_run() ever reads it — exactly the run_id-exists-but-not-yet-
    resumed window this guards against.
    """
    if not state.is_connected:
        return
    stage = _STAGE_BY_STEP.get(step)
    if stage is None:
        return
    try:
        get_client().set_run_stage(state.run_id, stage)
    except APIError:
        pass


if __name__ == "__main__":
    render()
