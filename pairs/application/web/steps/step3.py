import streamlit as st
from pairs.application.shared.state import AppState

def render(state: AppState) -> None:
    st.subheader("Etapa 3/5 - Revisão de SQLs")

    sqls = state.manager.list_sql_queries()
    if not sqls:
        st.warning("Não há SQLs gerados.")
        if st.button("Voltar", icon=":material/arrow_back:"):
            st.session_state.ui_step = 2
            st.rerun()
        return

    DIFFICULTY_LABEL = {"simple": "Simples", "medium": "Moderado", "hard": "Difícil"}
    options = [
        f"{i + 1}. [{DIFFICULTY_LABEL.get(item.difficulty, item.difficulty)}] {item.description}"
        for i, item in enumerate(sqls)
    ]

    if "step3_idx" not in st.session_state:
        st.session_state.step3_idx = 0

    selected = st.selectbox("SQL", options=options, index=st.session_state.step3_idx)
    idx = options.index(selected)
    st.session_state.step3_idx = idx
    current = sqls[idx]

    with st.container(border=True):
        new_desc = st.text_area("Descrição", value=current.description or "", height=80)
        new_sql  = st.text_area("SQL",       value=current.sql or "",         height=200)

        c_save, c_run, c_discard = st.columns(3)

        if c_save.button("Salvar", icon=":material/save:", width="stretch"):
            state.manager._sql_queries[idx].sql         = new_sql.strip()
            state.manager._sql_queries[idx].description = new_desc.strip()
            state.manager.save_sql_queries(state.sql_repo)
            st.success("Salvo.")

        if c_run.button("Executar", icon=":material/play_arrow:", width="stretch"):
            if not new_sql.strip():
                st.warning("Nenhum SQL para executar.")
                st.stop()
            try:
                LIMIT = 20
                limited_query = f"SELECT * FROM ({new_sql.strip().rstrip(';')}) AS __q LIMIT {LIMIT + 1}"
                rows = list(state.db_connection.fetch_all(limited_query))

                truncated = len(rows) > LIMIT
                rows = rows[:LIMIT]

                if not rows:
                    st.info("Nenhum resultado retornado.")
                else:
                    if truncated:
                        count_query = f"SELECT COUNT(*) AS total FROM ({new_sql.strip().rstrip(';')}) AS __q"
                        count_row = state.db_connection.fetch_one(count_query)
                        total = count_row["total"] if count_row else "?"
                        st.caption(f"{total} linhas retornadas — mostrando apenas as {LIMIT} primeiras")
                    else:
                        n = len(rows)
                        st.caption(f"{n} linha{'s' if n != 1 else ''} retornada{'s' if n != 1 else ''}")
                    st.dataframe(rows, width="stretch")

            except Exception as exc:
                st.error(f"Erro: {exc}")

        if c_discard.button("Descartar", icon=":material/delete:", width="stretch", type="tertiary"):
            state.manager._sql_queries.pop(idx)
            state.manager.save_sql_queries(state.sql_repo)
            st.session_state.step3_idx = max(0, idx - 1)
            st.rerun()

    c_back, _, c_go = st.columns([1, 4, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:"):
        st.session_state.ui_step = 2
        st.rerun()
    if c_go.button("Avançar", icon=":material/arrow_forward:"):
        st.session_state.ui_step = 4
        st.rerun()