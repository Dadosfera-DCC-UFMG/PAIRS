from __future__ import annotations

import json

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client
from benchmark_generator.application.web.job_ui import render_job_progress, start_job
from benchmark_generator.application.web.local_storage import clear_run_id

_JOB_KIND = "paraphrase_generation"
_STATUS_LABEL = {"approved": "✅ Aprovada", "rejected": "🚫 Rejeitada", "pending": "⏳ Pendente"}


def _render_stats(all_questions: list[dict]) -> None:
    with st.container(border=True):
        parents = sum(1 for q in all_questions if q["parent_id"] is None)
        children = sum(1 for q in all_questions if q["parent_id"] is not None)
        c1, c2, c3 = st.columns(3)
        c1.metric("Originais", parents)
        c2.metric("Paráfrases", children)
        c3.metric("Total", len(all_questions))


def _apply_edit(state: AppState, question_id, question: str, sql: str) -> None:
    """Store the edited entry; the API always re-checks its SQL and reports
    the resulting curation status — never a stale verdict."""
    try:
        result = get_client().update_question(
            state.run_id, question_id, question=question.strip(), sql=sql.strip() or None
        )
    except APIError as exc:
        st.error(f"Erro ao salvar: {exc.message}")
        return

    status = result["status"]
    if status == "pending":
        st.info("Entrada salva sem SQL — marcada como pendente.")
    elif status == "approved":
        st.success("Entrada salva. SQL executa e retorna linhas — aprovada.")
    else:
        st.error(f"Entrada salva, mas o SQL foi rejeitado: {result['status_reason']}")


def _render_editor(state: AppState, all_questions: list[dict]) -> None:
    d_dict = {"simple": "Simples", "medium": "Moderado", "hard": "Difícil"}
    options = [
        f"{i + 1}. ({'Original' if q['parent_id'] is None else 'Paráfrase'})"
        f" [{d_dict.get(q['difficulty'], q['difficulty'])} | {q['persona'] or '—'}]"
        f" {q['question']}"
        for i, q in enumerate(all_questions)
    ]

    idx = options.index(st.selectbox("Entrada", options=options))
    q = all_questions[idx]

    st.caption(f"Situação atual: {_STATUS_LABEL.get(q['status'], q['status'])}")
    if q["status"] == "rejected" and q["status_reason"]:
        st.warning(q["status_reason"])

    edited_question = st.text_area("Pergunta", value=q["question"] or "", height=120)
    edited_sql = st.text_area("SQL", value=q["sql"] or "", height=160)

    c_entry, c_run, c_discard = st.columns(3)
    client = get_client()

    if c_entry.button("Salvar entrada", icon=":material/save:", width="stretch"):
        with st.spinner("Revalidando SQL…"):
            _apply_edit(state, q["id"], edited_question, edited_sql)

    if c_run.button("Executar", icon=":material/play_arrow:", width="stretch"):
        if not edited_sql.strip():
            st.warning("Nenhum SQL para executar.")
            st.stop()
        # Running the edited SQL is itself an edit: persist it and re-check, so
        # the entry's status can never disagree with what the user just saw run.
        with st.spinner("Revalidando SQL…"):
            _apply_edit(state, q["id"], edited_question, edited_sql)
        try:
            preview = client.preview_sql(state.run_id, edited_sql)
        except APIError as exc:
            st.error(f"Erro: {exc.message}")
        else:
            rows = preview["rows"]
            if not rows:
                st.info("Nenhum resultado retornado.")
            else:
                if preview["truncated"]:
                    st.caption(
                        f"{preview.get('total', '?')} linhas retornadas — "
                        f"mostrando apenas as {len(rows)} primeiras"
                    )
                else:
                    n = len(rows)
                    st.caption(f"{n} linha{'s' if n != 1 else ''} retornada{'s' if n != 1 else ''}")
                st.dataframe(rows, width="stretch")

    if c_discard.button("Descartar entrada", icon=":material/delete_forever:", width="stretch", type="tertiary"):
        try:
            client.delete_question(state.run_id, q["id"])
        except APIError as exc:
            st.error(f"Erro ao descartar: {exc.message}")
        else:
            st.rerun()


def _render_export(state: AppState) -> None:
    with st.container(border=True):
        st.markdown("#### Exportar benchmark")
        include_rejected = st.checkbox("Incluir entradas rejeitadas", value=False)
        try:
            records = get_client().export_benchmark(state.run_id, include_rejected=include_rejected)
        except APIError as exc:
            st.error(f"Erro ao gerar exportação: {exc.message}")
            return

        st.caption(f"{len(records)} entradas no JSON.")
        st.download_button(
            "Baixar benchmark JSON",
            data=json.dumps(records, indent=2, ensure_ascii=False),
            file_name=f"benchmark_{state.dataset_id}.json",
            mime="application/json",
            icon=":material/download:",
            width="stretch",
            disabled=not records,
        )


def render(state: AppState) -> None:
    st.subheader("Etapa 5/5 — Paráfrases e revisão final")

    client = get_client()
    try:
        all_questions = client.list_questions(state.run_id)
    except APIError as exc:
        st.error(f"Erro ao carregar perguntas: {exc.message}")
        return

    _render_stats(all_questions)

    finished = render_job_progress(state, _JOB_KIND, "Gerando paráfrases")
    if finished is not None:
        if finished["status"] == "succeeded":
            result = finished.get("result") or {}
            st.toast(f"{result.get('generated', 0)} paráfrases geradas.", icon=":material/check_circle:")
            st.rerun()
        else:
            st.error(f"Falha ao gerar paráfrases: {finished.get('error')}")

    job_running = _JOB_KIND in state.active_jobs

    with st.container(border=True):
        st.markdown("#### Gerar paráfrases")
        num_para = st.number_input(
            "Paráfrases por pergunta", min_value=1,
            value=st.session_state.get("num_paraphrases", 3), disabled=job_running,
        )
        if st.button(
            "Gerar Paráfrases", icon=":material/auto_awesome:", width="stretch", disabled=job_running
        ):
            st.session_state.num_paraphrases = num_para
            try:
                job = client.start_paraphrase_generation(state.run_id, num_paraphrases=int(num_para))
            except APIError as exc:
                st.error(f"Erro ao iniciar geração: {exc.message}")
            else:
                start_job(state, _JOB_KIND, job)
                st.rerun()

    if all_questions:
        with st.container(border=True):
            st.markdown("#### Editar entrada")
            _render_editor(state, all_questions)

        _render_export(state)

    c_back, _, c_restart = st.columns([1, 2, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:"):
        st.session_state.ui_step = 4
        st.rerun()
    if c_restart.button("Recomeçar Pipeline", icon=":material/restart_alt:"):
        clear_run_id()
        st.session_state.app_state = AppState()
        st.session_state.ui_step = 1
        st.query_params.pop("run", None)
        st.rerun()
