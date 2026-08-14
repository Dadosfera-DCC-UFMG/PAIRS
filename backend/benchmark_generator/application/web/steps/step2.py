from __future__ import annotations

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client
from benchmark_generator.application.web.job_ui import render_job_progress, start_job

_JOB_KIND = "sql_generation"


def render(state: AppState) -> None:
    st.subheader("Etapa 2/5 - Geração de SQLs")

    finished = render_job_progress(state, _JOB_KIND, "Gerando SQLs")
    if finished is not None:
        if finished["status"] == "succeeded":
            result = finished.get("result") or {}
            st.toast(
                f"{result.get('generated', 0)} SQLs gerados, "
                f"{result.get('approved', 0)} aprovados na validação.",
                icon=":material/check_circle:",
            )
            st.session_state.ui_step = 3
            st.rerun()
        else:
            st.error(f"Falha ao gerar SQLs: {finished.get('error')}")

    job_running = _JOB_KIND in state.active_jobs

    with st.container(border=True):
        st.markdown("#### Quantidade de SQLs por Dificuldade")
        c1, c2, c3 = st.columns(3)
        simple = c1.number_input(
            "Simples", min_value=0, value=state.difficulties["simple"], disabled=job_running
        )
        medium = c2.number_input(
            "Moderado", min_value=0, value=state.difficulties["medium"], disabled=job_running
        )
        hard = c3.number_input(
            "Difícil", min_value=0, value=state.difficulties["hard"], disabled=job_running
        )
        state.difficulties = {"simple": int(simple), "medium": int(medium), "hard": int(hard)}

    c_back, _, c_go = st.columns([1, 4, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:", disabled=job_running):
        st.session_state.ui_step = 1
        st.rerun()

    if c_go.button("Gerar e avançar", icon=":material/auto_awesome:", disabled=job_running):
        if sum(state.difficulties.values()) == 0:
            st.warning("Informe ao menos um SQL a gerar.")
            return
        try:
            job = get_client().start_sql_generation(
                state.run_id, difficulties=state.difficulties, append=False
            )
        except APIError as exc:
            st.error(f"Erro ao iniciar geração: {exc.message}")
            return
        start_job(state, _JOB_KIND, job)
        st.rerun()
