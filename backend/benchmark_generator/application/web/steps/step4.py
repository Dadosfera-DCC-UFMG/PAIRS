from __future__ import annotations

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client
from benchmark_generator.application.web.job_ui import render_job_progress, start_job

_JOB_KIND = "question_generation"


def _render_add_persona(state: AppState, disabled: bool = False) -> None:
    if "persona_form_version" not in st.session_state:
        st.session_state.persona_form_version = 0

    with st.form("add_persona_form"):
        st.markdown("#### Adicionar Persona")
        v = st.session_state.persona_form_version
        role = st.text_input("Nome/Papel", key=f"persona_role_{v}", disabled=disabled)
        desc = st.text_area("Descrição", key=f"persona_desc_{v}", height=80, disabled=disabled)
        add_persona = st.form_submit_button("Adicionar", icon=":material/person_add:", disabled=disabled)

    if add_persona and not disabled:
        if not role.strip():
            st.warning("Informe o nome/papel da persona.")
            st.stop()
        state.personas.append({"role": role.strip(), "description": desc.strip()})
        st.session_state.persona_form_version += 1
        st.rerun()


def _render_persona_list(state: AppState, allow_delete: bool, questions_exist: bool) -> None:
    if not state.personas:
        return

    with st.container(border=True):
        st.markdown("#### Personas Cadastradas")
        for idx, persona in enumerate(state.personas):
            c1, c2 = st.columns([10, 1])
            c1.write(f"{idx + 1}. **{persona['role']}:** {persona['description']}")
            if allow_delete and c2.button("✕", key=f"rm_persona_{idx}", help="Remover"):
                state.personas.pop(idx)
                st.rerun()

        if allow_delete:
            if st.button("Salvar Personas", icon=":material/save:"):
                try:
                    get_client().save_personas(state.run_id, state.personas)
                except APIError as exc:
                    st.error(f"Erro ao salvar personas: {exc.message}")
                else:
                    st.toast("Personas salvas.", icon=":material/check_circle:")

        if st.button(
            "Gerar Perguntas", icon=":material/auto_awesome:", width="stretch",
            disabled=questions_exist,
        ):
            if not state.personas:
                st.warning("Adicione ao menos uma persona antes de gerar.")
                st.stop()
            try:
                job = get_client().start_question_generation(
                    state.run_id, personas=state.personas
                )
            except APIError as exc:
                st.error(f"Erro ao iniciar geração: {exc.message}")
                return
            start_job(state, _JOB_KIND, job)
            st.rerun()


def _render_question_editor(state: AppState, questions: list[dict]) -> None:
    d_dict = {"simple": "Simples", "medium": "Moderado", "hard": "Difícil"}
    options = [
        f"{i + 1}. [{d_dict.get(q['difficulty'], q['difficulty'])} | {q['persona'] or '—'}] {q['question'][:70]}"
        for i, q in enumerate(questions)
    ]
    with st.container(border=True):
        st.markdown("#### Perguntas")

        selected = st.selectbox("Pergunta", label_visibility="collapsed", options=options, index=0)
        idx = options.index(selected)
        q = questions[idx]

        new_question = st.text_area("Pergunta", value=q["question"], height=120)
        st.text_area("SQL associado", value=q["sql"] or "(SQL não disponível)", height=140, disabled=True)

        c_save, _, c_discard = st.columns([2, 3, 1])
        client = get_client()

        if c_save.button("Salvar Pergunta", icon=":material/save:"):
            try:
                client.update_question(state.run_id, q["id"], question=new_question.strip())
            except APIError as exc:
                st.error(f"Erro ao salvar: {exc.message}")
            else:
                st.toast("Pergunta salva.", icon=":material/check_circle:")

        if c_discard.button("Descartar", icon=":material/delete:", type="tertiary"):
            try:
                client.delete_question(state.run_id, q["id"])
            except APIError as exc:
                st.error(f"Erro ao descartar: {exc.message}")
            else:
                st.rerun()


def render(state: AppState) -> None:
    st.subheader("Etapa 4/5 - Perguntas por Persona")

    client = get_client()

    if not state.personas:
        try:
            state.personas = client.list_personas(state.run_id)
        except APIError as exc:
            st.error(f"Erro ao carregar personas: {exc.message}")
            return

    try:
        questions = client.list_questions(state.run_id)
    except APIError as exc:
        st.error(f"Erro ao carregar perguntas: {exc.message}")
        return

    finished = render_job_progress(state, _JOB_KIND, "Gerando perguntas")
    if finished is not None:
        if finished["status"] == "succeeded":
            result = finished.get("result") or {}
            st.toast(f"{result.get('generated', 0)} perguntas geradas.", icon=":material/check_circle:")
            st.rerun()
        else:
            st.error(f"Falha ao gerar perguntas: {finished.get('error')}")

    questions_exist = bool(questions)

    if not questions_exist:
        _render_add_persona(state, disabled=False)
        _render_persona_list(state, allow_delete=True, questions_exist=questions_exist)
    else:
        _render_persona_list(state, allow_delete=False, questions_exist=questions_exist)
        _render_question_editor(state, questions)

    if questions_exist:
        c_back, _, c_go = st.columns([1, 4, 1])
        if c_back.button("Voltar", icon=":material/arrow_back:"):
            st.session_state.ui_step = 3
            st.rerun()
        if c_go.button("Avançar", icon=":material/arrow_forward:"):
            st.session_state.ui_step = 5
            st.rerun()
