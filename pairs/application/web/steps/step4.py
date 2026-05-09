import streamlit as st
from pairs.application.shared.state import AppState
from pairs.domain.models import Persona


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
        state.personas.append(Persona(role=role.strip(), description=desc.strip()))
        st.session_state.persona_form_version += 1
        st.rerun()


def _render_persona_list(state: AppState, allow_delete: bool = True, questions_generated: bool = False) -> None:
    if not state.personas:
        return

    with st.container(border=True):
        st.markdown("#### Personas Cadastradas")
        for idx, persona in enumerate(state.personas):
            c1, c2 = st.columns([10, 1])
            c1.write(f"{idx + 1}. **{persona.role}:** {persona.description}")
            if allow_delete and c2.button("✕", key=f"rm_persona_{idx}", help="Remover"):
                state.personas.pop(idx)
                st.rerun()

        if allow_delete:
            if st.button("Salvar Personas", icon=":material/save:"):
                try:
                    state.persona_repo.save(state.personas)
                    st.success("Personas salvas com sucesso.")
                except Exception as exc:
                    st.error(f"Erro ao salvar personas: {exc}")

        if st.button("Gerar Perguntas", icon=":material/auto_awesome:", width="stretch", disabled=questions_generated):
            if not state.personas:
                st.warning("Adicione ao menos uma persona antes de gerar.")
                st.stop()
            with st.spinner("Gerando perguntas..."):
                try:
                    state.manager.generate_questions_by_persona(
                        generated_sqls=state.manager.list_sql_queries(),
                        personas=state.personas,
                        validate_sql_queries=False,
                    )
                    state.manager.save_questions(state.benchmark_repo)
                    st.rerun()
                except Exception as exc:
                    st.error(f"Erro: {exc}")


def _render_question_editor(state: AppState) -> None:
    questions = [q for q in state.manager.list_questions()]
    if not questions:
        st.info("Ainda não há perguntas. Clique em 'Gerar Perguntas'.")
        return
    d_dict = {
        "simple": "Simples",
        "medium": "Moderado",
        "hard": "Difícil"
    }

    options = [
        f"{i + 1}. [{d_dict[q.difficulty]} | {q.persona.role if q.persona else '—'}] {q.question[:70]}"
        for i, q in enumerate(questions)
    ]
    with st.container(border=True):
        st.markdown("#### Perguntas")

        selected = st.selectbox("Pergunta", label_visibility="collapsed", options=options, index=0)
        idx = options.index(selected)
        q = questions[idx]

        new_question = st.text_area("Pergunta", value=q.question, height=120)
        st.text_area("SQL associado", value=q.sql or "(SQL não disponível)", height=140, disabled=True)

        c_save, _, c_discard = st.columns([2, 3, 1])

        if c_save.button("Salvar Perguntas", icon=":material/save:"):
            real_idx = state.manager.list_questions().index(q)
            state.manager.update_question(real_idx, question=new_question.strip())
            state.manager.save_questions(state.benchmark_repo)
            st.success("Pergunta salva.")

        if c_discard.button("Discard", icon=":material/delete:", type="tertiary"):
            state.manager.delete_question(idx)
            # state.manager.save_questions(state.benchmark_repo)
            st.rerun()


def render(state: AppState) -> None:
    st.subheader("Etapa 4/5 - Perguntas por Persona")

    questions_generated = bool(state.manager.list_questions())

    if not questions_generated:
        _render_add_persona(state, disabled=False)
        _render_persona_list(state, allow_delete=True, questions_generated=questions_generated)
    else:
        _render_persona_list(state, allow_delete=False, questions_generated=questions_generated)

    if questions_generated:
        _render_question_editor(state)

    if questions_generated:
        c_back, _, c_go = st.columns([1, 4, 1])
        if c_back.button("Voltar", icon=":material/arrow_back:"):
            st.session_state.ui_step = 3
            st.rerun()

        if c_go.button("Avançar", icon=":material/arrow_forward:"):
            st.session_state.ui_step = 5
            st.rerun()