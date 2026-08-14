"""Headless orchestration of a pipeline run.

This is the reusable core beneath both the Streamlit UI and the future HTTP
API: it turns a persisted :class:`RunSetup` (plus a password supplied at call
time) back into a live :class:`BenchmarkManager`, with its dataset, database
connection and previously curated artifacts reloaded. No Streamlit, no HTTP —
just domain + persistence, so any front end can drive the same logic.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
import threading

from benchmark_generator import QuestionGenerator
from benchmark_generator.domain.benchmark_export import build_benchmark_export
from benchmark_generator.domain.benchmark_manager import BenchmarkManager
from benchmark_generator.domain.models import Dataset, Persona
from benchmark_generator.domain.paraphrase_evaluation_manager import ParaphraseEvaluationManager
from benchmark_generator.domain.run import Run, RunSetup
from benchmark_generator.generator.initial_sql_generator import InitialSQLGeneratorForBenchmark
from benchmark_generator.generator.paraphrase_generator import ParaphraseGenerator
from benchmark_generator.generator.question_by_persona_generator import QuestionByPersonaGenerator
from benchmark_generator.generator.sql_error_corrector import SQLErrorCorrector
from benchmark_generator.generator.sql_generator import SQLGenerator
from benchmark_generator.generator.sql_rewriter_for_paraphrase import SQLRewriterForParaphrase
from benchmark_generator.infra.sql_validation.sql_validator import SQLValidator
from benchmark_generator.llm.agents.roles import AgentRole
from benchmark_generator.llm.agents.runtime import AgentRuntime
from benchmark_generator.llm.agents.catalog import AgentCatalog
from benchmark_generator.llm.agents.configuration import AgentConfiguration
from benchmark_generator.llm.agents.config_store import (
    AgentConfigurationService,
    SQLiteAgentConfigurationRepository,
)
from benchmark_generator.llm.prompt.loader.loaders import FilePromptLoader
from benchmark_generator.llm.prompt_builder import PromptBuilder
from benchmark_generator.persistence.db.postgres_connection import PostgresConnection
from benchmark_generator.persistence.factory import (
    build_repositories,
    build_run_repository,
    build_run_setup_repository,
)
from benchmark_generator.util import get_logger, resolve_under_package


@dataclass
class RunContext:
    """A fully reconstructed run: identity, live manager, connection and repos."""

    run: Run
    setup: RunSetup
    dataset: Dataset
    db_connection: object
    manager: BenchmarkManager
    sql_repo: object
    benchmark_repo: object
    persona_repo: object
    personas: list[Persona] = field(default_factory=list)
    agent_configuration_id: str | None = None
    agent_configuration_name: str | None = None
    agent_runtime: AgentRuntime | None = None


class PipelineService:
    """Builds and reconstructs pipeline runs from persisted state."""

    def __init__(
        self,
        output_dir: str | Path,
        *,
        prompts_dir: str | Path | None = None,
        llm_service=None,
        prompt_builder: PromptBuilder | None = None,
        agent_runtime: AgentRuntime | None = None,
    ):
        self._output_dir = Path(output_dir)
        self._output_dir.mkdir(parents=True, exist_ok=True)
        # None means "resolve from the agent runtime's config" (see
        # _resolve_prompts_dir) rather than a fixed default —
        # agents_config.yaml at the project root is the source of truth for this.
        self._explicit_prompts_dir = Path(prompts_dir) if prompts_dir else None
        # `llm_service`, if given, is a single-service override applied to every
        # role (legacy path, still used by tests/notebooks that don't care
        # about per-role models). Otherwise every generator gets its own
        # service resolved per AgentRole through `agent_runtime` — see
        # docs/architecture.md §"Agentic LLM architecture".
        self._llm_service = llm_service
        self._prompt_builder = prompt_builder
        self._agent_runtime = agent_runtime
        self._run_repo = build_run_repository(self._output_dir)
        self._setup_repo = build_run_setup_repository(self._output_dir)
        self._agent_config_service = AgentConfigurationService(
            SQLiteAgentConfigurationRepository(self._output_dir / "benchmark.db")
        )
        self._agent_config_service.bootstrap()
        self._reconfigure_locks: dict[str, threading.Lock] = {}
        self._reconfigure_locks_guard = threading.Lock()
        self.logger = get_logger("PipelineService")

    @property
    def agent_configurations(self) -> AgentConfigurationService:
        return self._agent_config_service

    # -- run registry passthrough -------------------------------------

    def get_run(self, run_id: str) -> Run | None:
        return self._run_repo.get(run_id)

    def get_setup(self, run_id: str) -> RunSetup | None:
        return self._setup_repo.get(run_id)

    def list_runs(self) -> list[Run]:
        return self._run_repo.list()

    def set_run_stage(self, run_id: str, stage) -> None:
        """Record how far a run has progressed (used by clients to know where
        to land a resumed session — see RunStage)."""
        self._run_repo.set_stage(run_id, stage)

    # -- lifecycle ----------------------------------------------------

    def create_run(
        self,
        *,
        dataset_id: str,
        ddl: str,
        documentation: str | None,
        db_host: str,
        db_port: int,
        db_name: str,
        db_user: str,
        db_password: str,
        sql_dialect: str = "postgres",
        label: str | None = None,
        agent_configuration_id: str | None = None,
    ) -> RunContext:
        """Register a new run, persist its setup, and build a live manager."""
        run = self._run_repo.create(dataset_id, label=label or dataset_id)
        setup = RunSetup(
            run_id=run.id,
            dataset_id=dataset_id,
            ddl=ddl,
            documentation=documentation,
            sql_dialect=sql_dialect,
            db_host=db_host,
            db_port=db_port,
            db_name=db_name,
            db_user=db_user,
        )
        self._setup_repo.save(setup)
        self._agent_config_service.for_run(run.id, agent_configuration_id)
        return self._assemble(run, setup, db_password)

    def resume_run(self, run_id: str, *, db_password: str) -> RunContext:
        """Rebuild a run from its stored setup, reloading curated artifacts.

        :raises KeyError: if the run or its setup is not found.
        """
        run = self._run_repo.get(run_id)
        if run is None:
            raise KeyError(f"No run with id {run_id}")
        setup = self._setup_repo.get(run_id)
        if setup is None:
            raise KeyError(f"Run {run_id} has no persisted setup")
        return self._assemble(run, setup, db_password)

    # -- export -------------------------------------------------------

    def export_benchmark(
        self, run_id: str, *, include_rejected: bool = False
    ) -> list[dict]:
        """Build the downloadable benchmark JSON for a run.

        Reads persisted questions directly — no database or LLM needed — so it
        works from any front end, including the future API.
        """
        repos = build_repositories(self._output_dir, run_id=run_id)
        return build_benchmark_export(
            repos.benchmark_repo.load(), include_rejected=include_rejected
        )

    # -- assembly -----------------------------------------------------

    def build_manager(
        self,
        dataset: Dataset,
        db_connection,
        *,
        agent_runtime: AgentRuntime | None = None,
    ) -> BenchmarkManager:
        """Assemble a BenchmarkManager for a dataset + connection. Pure wiring."""
        service_for = self._service_resolver(agent_runtime)
        runtime_for_prompts = agent_runtime or self._agent_runtime
        prompt_builder = self._prompt_builder or PromptBuilder(
            loader=FilePromptLoader(str(self._resolve_prompts_dir(runtime_for_prompts))),
            locale=self._resolve_locale(runtime_for_prompts),
        )

        corrector = SQLErrorCorrector(
            llm_service=service_for(AgentRole.SQL_REPAIRER), prompt_builder=prompt_builder
        )
        validator = SQLValidator(
            schema=dataset.database_schema,
            db_connection=db_connection,
            corrector=corrector,
            sql_dialect="postgres",
            documentation=dataset.documentation,
        )
        return BenchmarkManager(
            question_generator=QuestionGenerator(
                service_for(AgentRole.QUESTION_DESIGNER), prompt_builder
            ),
            paraphrase_generator=ParaphraseGenerator(
                service_for(AgentRole.PARAPHRASER), prompt_builder
            ),
            initial_sql_generator=InitialSQLGeneratorForBenchmark(
                service_for(AgentRole.SQL_DESIGNER), prompt_builder
            ),
            sql_rewriter=SQLRewriterForParaphrase(
                llm_service=service_for(AgentRole.SQL_ALIGNER), prompt_builder=prompt_builder
            ),
            sql_validator=validator,
            sql_generator=SQLGenerator(service_for(AgentRole.QUESTION_TO_SQL), prompt_builder),
            question_by_persona_generator=QuestionByPersonaGenerator(
                service_for(AgentRole.PERSONA_WRITER), prompt_builder, dataset.id
            ),
            paraphrase_evaluation_manager_factory=lambda: ParaphraseEvaluationManager(),
            sql_dialect="PostgreSQL",
        )

    def _service_resolver(self, runtime: AgentRuntime | None = None):
        """Each generator asks for its own role's service; a single explicit
        `llm_service` override (legacy/tests) short-circuits every role to
        that one instance instead of consulting the agent runtime."""
        if self._llm_service is not None:
            return lambda _role: self._llm_service
        selected = runtime or self._agent_runtime or self._default_agent_runtime()
        return selected.routed_service_for

    def _default_agent_runtime(self) -> AgentRuntime:
        if self._agent_runtime is None:
            self._agent_runtime = AgentRuntime.default()
        return self._agent_runtime

    def _resolve_prompts_dir(self, runtime: AgentRuntime | None = None) -> Path:
        """An explicit `prompts_dir=` constructor arg wins; otherwise the
        agent runtime's configured path (agents_config.yaml's `prompts.
        prompts_dir`, or an AGENT_CONFIG_PATH override) is used, resolved
        against the package root when relative — the templates ship inside
        ``backend/prompts``."""
        if self._explicit_prompts_dir is not None:
            return self._explicit_prompts_dir
        return resolve_under_package((runtime or self._default_agent_runtime()).prompts_dir)

    def _resolve_locale(self, runtime: AgentRuntime | None = None) -> str:
        return (runtime or self._default_agent_runtime()).locale

    def _assemble(self, run: Run, setup: RunSetup, db_password: str) -> RunContext:
        dataset = Dataset(
            id=setup.dataset_id,
            schema=setup.ddl,
            documentation=setup.documentation,
        )

        db = PostgresConnection(
            host=setup.db_host,
            port=setup.db_port,
            database=setup.db_name,
            user=setup.db_user,
            password=db_password,
        )
        db.connect()

        configuration = self._agent_config_service.for_run(run.id)
        runtime = self._runtime_for_content(configuration.content)
        manager = self.build_manager(dataset, db, agent_runtime=runtime)

        repos = build_repositories(self._output_dir, run_id=run.id)
        self._reload_artifacts(manager, repos)
        try:
            personas = repos.persona_repo.load()
        except FileNotFoundError:
            personas = []

        return RunContext(
            run=run,
            setup=setup,
            dataset=dataset,
            db_connection=db,
            manager=manager,
            sql_repo=repos.sql_repo,
            benchmark_repo=repos.benchmark_repo,
            persona_repo=repos.persona_repo,
            personas=personas,
            agent_configuration_id=configuration.id,
            agent_configuration_name=configuration.name,
            agent_runtime=runtime,
        )

    def apply_agent_configuration(
        self,
        ctx: RunContext,
        configuration_id: str,
    ) -> RunContext:
        """Atomically rebuild a live run against another configuration.

        The caller must reject active jobs before entering this method.
        Persistence is updated only after the new manager has been assembled
        and its artifacts reloaded successfully.
        """
        lock = self._lock_for_run(ctx.run.id)
        with lock:
            selected = self._agent_config_service.repository.get(configuration_id)
            if selected is None:
                raise KeyError(f"Configuração {configuration_id} não encontrada")
            runtime = self._runtime_for_content(selected.content)
            manager = self.build_manager(
                ctx.dataset, ctx.db_connection, agent_runtime=runtime
            )
            repos = build_repositories(self._output_dir, run_id=ctx.run.id)
            self._reload_artifacts(manager, repos)
            self._agent_config_service.repository.set_for_run(ctx.run.id, selected.id)
            return RunContext(
                run=ctx.run,
                setup=ctx.setup,
                dataset=ctx.dataset,
                db_connection=ctx.db_connection,
                manager=manager,
                sql_repo=repos.sql_repo,
                benchmark_repo=repos.benchmark_repo,
                persona_repo=repos.persona_repo,
                personas=ctx.personas,
                agent_configuration_id=selected.id,
                agent_configuration_name=selected.name,
                agent_runtime=runtime,
            )

    def _runtime_for_content(self, content: dict) -> AgentRuntime:
        if self._agent_runtime is not None:
            return self._agent_runtime
        config = AgentConfiguration.from_mapping(content)
        return AgentRuntime.from_catalog(AgentCatalog(config))

    def _lock_for_run(self, run_id: str) -> threading.Lock:
        with self._reconfigure_locks_guard:
            return self._reconfigure_locks.setdefault(run_id, threading.Lock())

    def _reload_artifacts(self, manager: BenchmarkManager, repos) -> None:
        for label, load, repo in (
            ("SQL queries", manager.load_sql_queries, repos.sql_repo),
            ("questions", manager.load_questions, repos.benchmark_repo),
        ):
            try:
                load(repo)
            except FileNotFoundError:
                continue
            except Exception as exc:  # noqa: BLE001 — non-fatal, log and move on
                self.logger.warning("Could not reload %s: %s", label, exc)
