import streamlit as st
from pairs.application.shared.state import AppState


def _generate_paraphrases(state: AppState, num_paraphrases: int) -> None:
    parents = [
        (i, q)
        for i, q in enumerate(state.manager.list_questions())
        if q.parent_id is None
    ]
    if not parents:
        st.warning("Não há perguntas para parafrasear.")
        return

    progress = st.progress(0)
    try:
        for done, (idx, _) in enumerate(parents, start=1):
            state.manager.paraphrase_question(idx, num_paraphrases=num_paraphrases)
            progress.progress(done / len(parents))
        st.success("Paráfrases geradas. Revise e edite as entradas abaixo antes de salvar.")
    except Exception as exc:
        st.error(f"Erro: {exc}")


def _render_stats(state: AppState, all_questions: list) -> None:
    with st.container(border=True):
        parents  = sum(1 for q in all_questions if q.parent_id is None)
        children = sum(1 for q in all_questions if q.parent_id is not None)
        count_all = len(all_questions)
        c1, c2, c3 = st.columns(3)
        c1.metric("Originais",  parents)
        c2.metric("Paráfrases", children)
        c3.metric("Total",      count_all)

        left, right = st.columns(2)
        with left:
            if st.button("Atualizar Janela", icon=":material/refresh:", width="stretch"):
                st.rerun()

        with right:
            if st.button("Salvar Mudanças", icon=":material/file_download:", width="stretch"):
                state.manager.save_questions(state.benchmark_repo)
                st.success("Arquivo salvo.")


def _render_editor(state: AppState, all_questions: list) -> None:
    d_dict = {"simple": "Simples", "medium": "Moderado", "hard": "Difícil"}
    options = [
        f"{i + 1}. ({'Original' if q.parent_id is None else 'Paráfrase'})"
        f" [{d_dict.get(q.difficulty, q.difficulty)} | {q.persona.role if q.persona else '—'}]"
        f" {q.question}"
        for i, q in enumerate(all_questions)
    ]

    idx = options.index(st.selectbox("Entrada", options=options))
    q   = all_questions[idx]

    edited_question = st.text_area("Pergunta", value=q.question or "", height=120)
    edited_sql      = st.text_area("SQL",      value=q.sql      or "", height=160)

    c_entry, c_run, c_discard = st.columns(3)

    if c_entry.button("Salvar entrada", icon=":material/save:", width="stretch"):
        state.manager.update_question(idx, question=edited_question.strip(), sql=edited_sql.strip())
        state.manager.save_questions(state.benchmark_repo)
        st.success("Entrada atualizada.")
    if c_run.button("Executar", icon=":material/play_arrow:", width="stretch"):
        if not edited_sql.strip():
            st.warning("Nenhum SQL para executar.")
            st.stop()
        try:
            LIMIT = 20
            limited_query = f"SELECT * FROM ({edited_sql.strip().rstrip(';')}) AS __q LIMIT {LIMIT + 1}"
            rows = list(state.db_connection.fetch_all(limited_query))

            truncated = len(rows) > LIMIT
            rows = rows[:LIMIT]

            if not rows:
                st.info("Nenhum resultado retornado.")
            else:
                if truncated:
                    count_query = f"SELECT COUNT(*) AS total FROM ({edited_sql.strip().rstrip(';')}) AS __q"
                    count_row = state.db_connection.fetch_one(count_query)
                    total = count_row["total"] if count_row else "?"
                    st.caption(f"{total} linhas retornadas — mostrando apenas as {LIMIT} primeiras")
                else:
                    n = len(rows)
                    st.caption(f"{n} linha{'s' if n != 1 else ''} retornada{'s' if n != 1 else ''}")
                st.dataframe(rows, width="stretch")

        except Exception as exc:
            st.error(f"Erro: {exc}")
    if c_discard.button("Descartar entrada", icon=":material/delete_forever:", width="stretch", type="tertiary"):
        state.manager.remove_question(idx)
        st.rerun()


def render(state: AppState) -> None:
    st.subheader("Etapa 5/5 — Paráfrases e revisão final")

    # Estatísticas
    all_questions = state.manager.list_questions()
    _render_stats(state, all_questions)

    # Geração
    with st.container(border=True):
        st.markdown("#### Gerar paráfrases")
        num_para = st.number_input(
            "Paráfrases por pergunta",
            min_value=1,
            value=st.session_state.get("num_paraphrases", 3),
        )
        if st.button("Gerar Paráfrases", icon=":material/auto_awesome:", width="stretch"):
            st.session_state.num_paraphrases = num_para
            _generate_paraphrases(state, num_para)

    # Editor
    if all_questions:
        with st.container(border=True):
            st.markdown("#### Editar entrada")
            _render_editor(state, all_questions)

    # Navegação
    c_back, _, c_restart = st.columns([1, 2, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:"):
        st.session_state.ui_step = 4
        st.rerun()
    if c_restart.button("Recomeçar Pipeline", icon=":material/restart_alt:"):
        st.session_state.app_state = AppState()
        st.session_state.ui_step = 1
        st.rerun()