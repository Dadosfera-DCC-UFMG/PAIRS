from __future__ import annotations

import streamlit as st

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.client import get_client
from benchmark_generator.application.web.local_storage import clear_run_id, persist_run_id

# Where to land when a run is resumed, based on the stage it reached. setup
# and sql_generation both go to step 2 (nothing to curate yet); later stages
# jump straight to their screen so a resumed session need not redo earlier
# steps.
_STAGE_TO_STEP = {
    "setup": 2,
    "sql_generation": 2,
    "sql_review": 3,
    "questions": 4,
    "paraphrase": 5,
}


def _apply_run(state: AppState, run: dict) -> None:
    state.run_id = run["id"]
    state.run = run
    state.dataset_id = run["dataset_id"]
    st.query_params["run"] = run["id"]
    persist_run_id(run["id"])


def _render_resume(state: AppState) -> bool:
    """Offer to reconnect a run named in the URL/localStorage without
    re-uploading the schema — only the password is missing (never persisted).

    :return: ``True`` if this screen is still showing (waiting on user input
        — the caller should stop rendering below it), ``False`` once it's
        resolved one way or another and the caller should carry on (e.g. into
        the setup form).
    """
    client = get_client()
    try:
        run = client.get_run(state.run_id)
    except APIError:
        # The remembered run no longer exists on the API (expired, or its
        # storage moved)
        st.toast(
            "A última sessão foi perdida. Uma nova sessão será iniciada.",
            icon=":material/warning:",
        )
        clear_run_id()
        state.run_id = None
        st.query_params.pop("run", None)
        return False

    st.info(
        f"Sessão existente detectada (`{run['id'][:8]}…`, dataset **{run['dataset_id']}**). "
        "Informe a senha do banco para retomá-la sem reenviar os arquivos."
    )
    with st.form("resume_form"):
        pw = st.text_input("Senha do banco", type="password")
        resume = st.form_submit_button("Retomar sessão", icon=":material/restore:")

    if not resume:
        return True

    with st.spinner("Retomando sessão…"):
        try:
            resumed = client.resume_run(state.run_id, db_password=pw)
        except APIError as exc:
            st.error(f"Não foi possível retomar a sessão: {exc.message}")
            return True

    _apply_run(state, resumed)
    st.session_state.ui_step = _STAGE_TO_STEP.get(resumed.get("stage"), 2)
    st.rerun()
    return True


def _render_setup_form(state: AppState) -> None:
    st.info(
        "Faça upload do arquivo SQL (DDL) que representa o schema do banco de "
        "dados, e uma documentação (em Markdown ou TXT) que descreva as "
        "tabelas, colunas e relações. Em seguida, preencha as informações de "
        "conexão com o banco de dados para validação dos SQLs gerados."
    )

    try:
        configurations = get_client().list_agent_configurations()
    except APIError as exc:
        st.error(f"Não foi possível carregar as configurações de agentes: {exc.message}")
        return
    config_ids = [item["id"] for item in configurations]
    default = next((item for item in configurations if item["is_default"]), configurations[0])
    selected_index = (
        config_ids.index(state.agent_configuration_id)
        if state.agent_configuration_id in config_ids
        else config_ids.index(default["id"])
    )
    state.agent_configuration_id = st.selectbox(
        "Configuração de agentes",
        config_ids,
        index=selected_index,
        format_func=lambda value: next(
            item["name"] for item in configurations if item["id"] == value
        ),
        help="A sessão usa esta configuração; editá-la afeta a sessão.",
    )

    with st.container(border=True):
        st.markdown("### Upload de Arquivos")
        state.dataset_id = st.text_input(
            "Dataset ID", value=state.dataset_id, placeholder="Ex: my_database_v1"
        )

        left, right = st.columns(2)
        with left:
            uploaded_ddl = st.file_uploader("Schema SQL (DDL)", type=["sql"])
            if uploaded_ddl:
                state.ddl = uploaded_ddl.read().decode("utf-8")
        with right:
            uploaded_doc = st.file_uploader("Documentação do Banco de Dados", type=["md", "txt"])
            if uploaded_doc:
                state.documentation = uploaded_doc.read().decode("utf-8")

    with st.form("setup_form"):
        st.markdown("#### Conexão com o Banco de Dados")
        st.selectbox(
            "SGBD", options=["PostgreSQL"], disabled=True,
            help="Atualmente, apenas PostgreSQL é suportado.",
        )

        left, right = st.columns(2)
        with left:
            state.db_host = st.text_input("Host", value=state.db_host)
            state.db_name = st.text_input("Nome do Banco", value=state.db_name)
            state.db_user = st.text_input("Usuário", value=state.db_user)
        with right:
            state.db_port = st.text_input("Porta", value=state.db_port)
            state.db_password = st.text_input(
                "Senha", type="password", value=state.db_password
            )

        submitted = st.form_submit_button("Criar sessão e conectar")

    if not submitted:
        return

    if not (state.dataset_id and state.ddl and state.documentation):
        st.error("Envie o schema (DDL) e a documentação antes de continuar.")
        return

    with st.spinner("Conectando e criando sessão…"):
        try:
            run = get_client().create_run(
                dataset_id=state.dataset_id,
                ddl=state.ddl,
                documentation=state.documentation or None,
                db_host=state.db_host,
                db_port=int(state.db_port),
                db_name=state.db_name,
                db_user=state.db_user,
                db_password=state.db_password,
                label=state.dataset_id,
                agent_configuration_id=state.agent_configuration_id,
            )
        except APIError as exc:
            st.error(f"Erro ao criar sessão: {exc.message}")
            return

    _apply_run(state, run)
    st.success("Conectado com sucesso.")


def render(state: AppState) -> None:
    st.subheader("Etapa 1/5 - Configuração")

    if state.run_id and not state.is_connected:
        if _render_resume(state):
            return

    if not state.is_connected:
        _render_setup_form(state)

    if state.is_connected:
        st.success(f"Sessão ativa: dataset **{state.run['dataset_id']}**.")
        if st.button("Próximo", icon=":material/arrow_forward:"):
            st.session_state.ui_step = 2
            st.rerun()
