from __future__ import annotations

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client

_DIFFICULTY_LABEL = {"simple": "Simples", "medium": "Moderado", "hard": "Difícil"}
_STATUS_BADGE = {"pending": "", "approved": "✅ ", "rejected": "🚫 "}


def _apply_edit(state: AppState, sql_id: str, sql: str, description: str) -> None:
    """Store the edited SQL and re-check it; the API always re-validates and
    reports the resulting curation status — never a stale verdict."""
    try:
        result = get_client().update_sql(
            state.run_id, sql_id, sql=sql.strip(), description=description.strip()
        )
    except APIError as exc:
        st.error(f"Erro ao salvar: {exc.message}")
        return

    status = result["status"]
    if status == "approved":
        st.success("Salvo. SQL executa e retorna linhas — aprovado.")
    else:
        st.error(f"Salvo, mas o SQL foi rejeitado: {result['status_reason']}")


def _render_preview(state: AppState, sql: str) -> None:
    if not sql.strip():
        st.warning("Nenhum SQL para executar.")
        return
    try:
        preview = get_client().preview_sql(state.run_id, sql)
    except APIError as exc:
        st.error(f"Erro ao executar: {exc.message}")
        return

    rows = preview["rows"]
    if not rows:
        st.info("Nenhum resultado retornado.")
        return
    if preview["truncated"]:
        total = preview.get("total", "?")
        st.caption(f"{total} linhas retornadas — mostrando apenas as {len(rows)} primeiras")
    else:
        n = len(rows)
        st.caption(f"{n} linha{'s' if n != 1 else ''} retornada{'s' if n != 1 else ''}")
    st.dataframe(rows, width="stretch")


def render(state: AppState) -> None:
    st.subheader("Etapa 3/5 - Revisão de SQLs")

    client = get_client()
    try:
        sqls = client.list_sqls(state.run_id)
    except APIError as exc:
        st.error(f"Erro ao carregar SQLs: {exc.message}")
        return

    if not sqls:
        st.warning("Não há SQLs gerados.")
        if st.button("Voltar", icon=":material/arrow_back:"):
            st.session_state.ui_step = 2
            st.rerun()
        return

    options = [
        f"{i + 1}. {_STATUS_BADGE.get(item['status'], '')}"
        f"[{_DIFFICULTY_LABEL.get(item['difficulty'], item['difficulty'])}] {item['description']}"
        for i, item in enumerate(sqls)
    ]

    if "step3_idx" not in st.session_state:
        st.session_state.step3_idx = 0
    st.session_state.step3_idx = min(st.session_state.step3_idx, len(sqls) - 1)

    selected = st.selectbox("SQL", options=options, index=st.session_state.step3_idx)
    idx = options.index(selected)
    st.session_state.step3_idx = idx
    current = sqls[idx]

    with st.container(border=True):
        if current["status"] == "rejected" and current["status_reason"]:
            st.warning(f"Rejeitado na validação: {current['status_reason']}")

        new_desc = st.text_area("Descrição", value=current["description"] or "", height=80)
        new_sql = st.text_area("SQL", value=current["sql"] or "", height=200)

        c_save, c_run, c_discard = st.columns(3)

        if c_save.button("Salvar", icon=":material/save:", width="stretch"):
            with st.spinner("Revalidando SQL…"):
                _apply_edit(state, current["id"], new_sql, new_desc)

        if c_run.button("Executar", icon=":material/play_arrow:", width="stretch"):
            # Running the edited SQL is itself an edit: persist it and
            # re-check first, so the curation status can never disagree with
            # what the user just saw run.
            with st.spinner("Revalidando SQL…"):
                _apply_edit(state, current["id"], new_sql, new_desc)
            _render_preview(state, new_sql)

        if c_discard.button("Descartar", icon=":material/delete:", width="stretch", type="tertiary"):
            try:
                client.delete_sql(state.run_id, current["id"])
            except APIError as exc:
                st.error(f"Erro ao descartar: {exc.message}")
            else:
                st.session_state.step3_idx = max(0, idx - 1)
                st.rerun()

    c_back, _, c_go = st.columns([1, 4, 1])
    if c_back.button("Voltar", icon=":material/arrow_back:"):
        st.session_state.ui_step = 2
        st.rerun()
    if c_go.button("Avançar", icon=":material/arrow_forward:"):
        st.session_state.ui_step = 4
        st.rerun()
