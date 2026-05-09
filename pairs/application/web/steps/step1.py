from __future__ import annotations

import tempfile
from pathlib import Path
import streamlit as st

from pairs import QuestionGenerator
from pairs.application.shared.state import AppState, PROJECT_ROOT
from pairs.domain.benchmark_manager import BenchmarkManager
from pairs.domain.paraphrase_evaluation_manager import ParaphraseEvaluationManager
from pairs.domain.sql_repository import JSONSQLRepository
from pairs.generator.initial_sql_generator import InitialSQLGeneratorForBenchmark
from pairs.generator.paraphrase_generator import ParaphraseGenerator
from pairs.generator.question_by_persona_generator import QuestionByPersonaGenerator
from pairs.generator.sql_error_corrector import SQLErrorCorrector
from pairs.generator.sql_generator import SQLGenerator
from pairs.generator.sql_rewriter_for_paraphrase import SQLRewriterForParaphrase
from pairs.infra.sql_validation.sql_validator import SQLValidator
from pairs.llm.context import default_llm_context
from pairs.llm.prompt.loader.loaders import FilePromptLoader
from pairs.llm.prompt_builder import PromptBuilder
from pairs.persistence import JSONBenchmarkRepository
from pairs.persistence.dataset_loader import SQLAndDocumentationFileDatasetLoader
from pairs.persistence.db.postgres_connection import PostgresConnection
from pairs.persistence.persona_repository import JSONPersonaRepository

def _resolve(path: str) -> Path:
    p = Path(path)
    if p.is_absolute():
        return p
    absolute = PROJECT_ROOT / p
    if absolute.exists():
        return absolute
    return p

def _build_manager(state: AppState) -> None:
    output_dir = Path(state.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    state.sql_repo       = JSONSQLRepository(str(output_dir / "sqls.json"))
    state.benchmark_repo = JSONBenchmarkRepository(str(output_dir / "benchmark.json"))
    state.persona_repo   = JSONPersonaRepository(str(output_dir / "persona.json"))

    prompts_path = PROJECT_ROOT / "prompts"
    prompt_loader = FilePromptLoader(str(prompts_path))
    llm_service = default_llm_context.llm_service
    prompt_builder = PromptBuilder(loader=prompt_loader)

    corrector = SQLErrorCorrector(llm_service=llm_service, prompt_builder=prompt_builder)
    validator = SQLValidator(
        schema=state.dataset.database_schema,
        db_connection=state.db_connection,
        corrector=corrector,
        sql_dialect="postgres",
        documentation=state.dataset.documentation,
    )

    question_gen = QuestionGenerator(llm_service, prompt_builder)
    question_persona_gen = QuestionByPersonaGenerator(
        llm_service,
        prompt_builder,
        state.dataset.id,
    )
    initial_sql_gen = InitialSQLGeneratorForBenchmark(llm_service, prompt_builder)
    paraphrase_gen = ParaphraseGenerator(llm_service, prompt_builder)
    sql_gen = SQLGenerator(llm_service, prompt_builder)
    sql_rewriter = SQLRewriterForParaphrase(
        llm_service=llm_service,
        prompt_builder=prompt_builder,
    )

    state.manager = BenchmarkManager(
        question_generator=question_gen,
        paraphrase_generator=paraphrase_gen,
        initial_sql_generator=initial_sql_gen,
        sql_rewriter=sql_rewriter,
        sql_validator=validator,
        sql_generator=sql_gen,
        question_by_persona_generator=question_persona_gen,
        paraphrase_evaluation_manager_factory=lambda: ParaphraseEvaluationManager(),
        sql_dialect="PostgreSQL",
    )

def _connect_to_db(state: AppState) -> None:
    db = PostgresConnection(
        host=state.db_host,
        port=int(state.db_port),
        database=state.db_name,
        user=state.db_user,
        password=state.db_password,
    )
    db.connect()
    state.db_connection = db

def _load_dataset(state: AppState) -> None:
    loader = SQLAndDocumentationFileDatasetLoader(
        sql_path=_resolve(state.sql_path),
        doc_path=_resolve(state.doc_path),
        dataset_id=state.dataset_id,
    )
    state.dataset = loader.load()


def render(state: AppState) -> None:
    st.subheader("Etapa 1/5 - Configuração")
    st.info("Faça upload do arquivo SQL (DDL) que representa o schema do banco de dados, e uma documentação (em Markdown ou TXT) que descreva as tabelas, colunas e relações. Em seguida, preencha as informações de conexão com o banco de dados para validação dos SQLs gerados.")

    with st.container(border=True):
        # Title
        st.markdown("### Upload de Arquivos")

        state.dataset_id = st.text_input("Dataset ID", value=state.dataset_id, placeholder="Ex: my_database_v1")

        left, right = st.columns(2)
        with left:
            uploaded_ddl = st.file_uploader("Schema SQL (DDL)", type=["sql"], accept_multiple_files=False)
            if uploaded_ddl:
                tmp = Path(tempfile.mkdtemp()) / uploaded_ddl.name
                tmp.write_bytes(uploaded_ddl.read())
                state.sql_path = str(tmp)
        with right:
            uploaded_doc = st.file_uploader("Documentação do Banco de Dados", type=["md", "txt"], accept_multiple_files=False)
            if uploaded_doc:
                tmp_doc = Path(tempfile.mkdtemp()) / uploaded_doc.name
                tmp_doc.write_bytes(uploaded_doc.read())
                state.doc_path = str(tmp_doc)

        state.output_dir = st.text_input("Diretório de Saída", value=state.output_dir)

    with st.form("setup_form"):
        st.markdown("#### Conexão com o Banco de Dados")

        st.selectbox("SGBD", options=["PostgreSQL"], disabled=True, help="Atualmente, apenas PostgreSQL é suportado.")

        left, right = st.columns(2)
        with left:
            state.db_host = st.text_input("Host", value=state.db_host)
            state.db_name = st.text_input("Nome do Banco", value=state.db_name)
            state.db_user = st.text_input("Usuário", value=state.db_user)
        with right:
            state.db_port = st.text_input("Porta", value=state.db_port)
            state.db_password = st.text_input("Senha", type="password", value=state.db_password)

        submitted = st.form_submit_button("Conectar e Validar")

    if submitted:
        with st.spinner("Conectando ao banco..."):
            try:
                _connect_to_db(state)

                state.is_connected = True
                st.success("Conectado com sucesso.")
            except Exception as exc:
                state.is_connected = False
                st.error(f"Erro: {exc}")

    # Navigation Button
    if (
        getattr(state, "is_connected", False)
        and state.dataset_id
        and state.sql_path
        and state.doc_path
    ):
        try:
            _load_dataset(state)
            _build_manager(state)
        except Exception as exc:
            st.error(f"Erro ao carregar dataset: {exc}")
            return

        if st.button("Próximo", icon=":material/arrow_forward:"):
            st.session_state.ui_step = 2
            st.rerun()