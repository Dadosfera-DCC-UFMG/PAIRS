"""PipelineService: run creation/resume rebuilds a live RunContext from
persisted state, and never persists the DB password (see RunSetup)."""

from __future__ import annotations

import pytest

import benchmark_generator.service.pipeline_service as pipeline_service_module
from benchmark_generator.domain.models import BenchmarkEntry, Dataset
from benchmark_generator.domain.run import RunStage
from benchmark_generator.service import PipelineService
from tests.conftest import FakeConnection


@pytest.fixture(autouse=True)
def fake_postgres(monkeypatch):
    """Replace the real PostgresConnection everywhere the service constructs one."""
    monkeypatch.setattr(pipeline_service_module, "PostgresConnection", FakeConnection)


@pytest.fixture
def service(tmp_path) -> PipelineService:
    return PipelineService(
        tmp_path / "output",
        prompts_dir=tmp_path,  # unused: llm_service/prompt_builder are stubbed below
        llm_service=object(),
        prompt_builder=object(),
    )


def _create(service: PipelineService, **overrides):
    kwargs = dict(
        dataset_id="ds1",
        ddl="CREATE TABLE t(x int);",
        documentation="docs",
        db_host="h",
        db_port=5432,
        db_name="d",
        db_user="u",
        db_password="secret",
    )
    kwargs.update(overrides)
    return service.create_run(**kwargs)


class TestCreateRun:
    def test_registers_run_and_setup(self, service: PipelineService):
        ctx = _create(service)

        assert service.get_run(ctx.run.id) is not None
        assert service.get_setup(ctx.run.id) is not None

    def test_connects_and_assembles_a_manager(self, service: PipelineService):
        ctx = _create(service)

        assert ctx.db_connection.connected
        assert ctx.manager is not None
        assert ctx.dataset.id == "ds1"

    def test_password_is_never_persisted(self, service: PipelineService):
        ctx = _create(service)

        setup = service.get_setup(ctx.run.id)
        assert not hasattr(setup, "db_password")

    def test_appears_in_list_runs(self, service: PipelineService):
        ctx = _create(service)

        assert ctx.run.id in {r.id for r in service.list_runs()}


class TestResumeRun:
    def test_rebuilds_context_from_persisted_setup(self, service: PipelineService):
        created = _create(service, ddl="CREATE TABLE t(x int);")

        resumed = service.resume_run(created.run.id, db_password="secret")

        assert resumed.run.id == created.run.id
        assert resumed.dataset.schema == "CREATE TABLE t(x int);"
        assert resumed.db_connection.connected

    def test_reloads_previously_saved_questions(self, service: PipelineService):
        created = _create(service)
        entry = BenchmarkEntry(
            dataset_id="ds1", question="q?", difficulty="simple",
            query_patterns=[], tables=[],
        )
        created.manager.add_question(entry)
        created.manager.save_questions(created.benchmark_repo)

        resumed = service.resume_run(created.run.id, db_password="secret")

        assert [q.question for q in resumed.manager.list_questions()] == ["q?"]

    def test_unknown_run_raises_key_error(self, service: PipelineService):
        with pytest.raises(KeyError):
            service.resume_run("nope", db_password="x")

    def test_missing_setup_raises_key_error(self, service: PipelineService, tmp_path):
        # A run exists in the registry but its setup was never persisted.
        run = service._run_repo.create("ds1")
        with pytest.raises(KeyError):
            service.resume_run(run.id, db_password="x")


class TestExportBenchmark:
    def test_reads_persisted_questions_without_a_live_connection(self, service: PipelineService):
        created = _create(service)
        entry = BenchmarkEntry(
            dataset_id="ds1", question="q?", difficulty="simple",
            query_patterns=[], tables=[], sql="SELECT 1",
        )
        created.manager.add_question(entry)
        created.manager.save_questions(created.benchmark_repo)

        # A fresh service instance, standing in for "the API in a different
        # process" — export must not require a resumed/live RunContext.
        other_service = PipelineService(
            service._output_dir, prompts_dir=service._output_dir,
            llm_service=object(), prompt_builder=object(),
        )

        records = other_service.export_benchmark(created.run.id)

        assert records == [{
            "id": str(entry.id),
            "parent_id": None,
            "db_id": "ds1",
            "question": "q?",
            "difficulty": "simple",
            "sql": "SELECT 1",
            "persona": None,
        }]

    def test_empty_when_no_questions_persisted(self, service: PipelineService):
        created = _create(service)
        assert service.export_benchmark(created.run.id) == []


class TestAgentRuntimeWiring:
    """build_manager resolves one LLMService per AgentRole through the
    injected AgentRuntime, instead of sharing a single global instance —
    the core of the agentic LLM architecture (docs/architecture.md)."""

    def test_generators_receive_distinct_services_per_role(self, tmp_path, monkeypatch):
        import benchmark_generator.llm.agents.client_factory as client_factory_module
        from benchmark_generator.llm.agents.catalog import AgentCatalog
        from benchmark_generator.llm.agents.configuration import AgentConfiguration
        from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
        from benchmark_generator.llm.agents.roles import AgentRole
        from benchmark_generator.llm.agents.runtime import AgentRuntime

        class _FakeService:
            def __init__(self, model: str):
                self.model = model

            def generate_response(self, prompt: str) -> str:
                return f"response-from-{self.model}"

        monkeypatch.setattr(
            client_factory_module, "build_llm_service",
            lambda settings: _FakeService(settings.model),
        )

        config = AgentConfiguration(
            default_model_profile="default",
            model_profiles={
                "strong": ModelProfile(provider="openai", model="gpt-5"),
                "cheap": ModelProfile(provider="openai", model="gpt-5-mini"),
            },
            agents={
                f"{role.value}_agent": AgentProfile(
                    name=f"{role.value}_agent",
                    role=role,
                    model_profile="strong" if role == AgentRole.SQL_DESIGNER else "cheap",
                )
                for role in AgentRole
            },
            static_assignments={role: f"{role.value}_agent" for role in AgentRole},
        )
        runtime = AgentRuntime.from_catalog(AgentCatalog(config))

        service = PipelineService(
            tmp_path / "output", prompts_dir=tmp_path,
            prompt_builder=object(), agent_runtime=runtime,
        )
        ctx = _create(service)

        # Generators still hold something that behaves like an LLMService
        # (RoutedLLMService, routing through the executor) — calling it
        # reaches the fake bound to that role's configured model.
        sql_service = ctx.manager._initial_sql_generator.llm_service
        paraphrase_service = ctx.manager._paraphrase_generator.llm_service
        assert sql_service.generate_response("x") == "response-from-gpt-5"
        assert paraphrase_service.generate_response("x") == "response-from-gpt-5-mini"

    def test_explicit_llm_service_override_still_wins_over_agent_runtime(self, tmp_path):
        from benchmark_generator.llm.agents.runtime import AgentRuntime

        sentinel = object()
        service = PipelineService(
            tmp_path / "output", prompts_dir=tmp_path,
            llm_service=sentinel, prompt_builder=object(),
            agent_runtime=AgentRuntime.from_env(),
        )
        ctx = _create(service)

        assert ctx.manager._paraphrase_generator.llm_service is sentinel

    def test_prompts_dir_and_locale_fall_back_to_the_agent_runtime_config(self, tmp_path):
        from benchmark_generator.llm.agents.catalog import AgentCatalog
        from benchmark_generator.llm.agents.configuration import AgentConfiguration
        from benchmark_generator.llm.agents.models import AgentProfile, ModelProfile
        from benchmark_generator.llm.agents.roles import AgentRole
        from benchmark_generator.llm.agents.runtime import AgentRuntime

        prompts_root = tmp_path / "custom_prompts"
        (prompts_root / "en_US").mkdir(parents=True)

        config = AgentConfiguration(
            default_model_profile="default",
            model_profiles={"default": ModelProfile(provider="openai", model="m")},
            agents={
                f"{role.value}_agent": AgentProfile(
                    name=f"{role.value}_agent", role=role, model_profile="default"
                )
                for role in AgentRole
            },
            static_assignments={role: f"{role.value}_agent" for role in AgentRole},
            prompts_dir=str(prompts_root),
            locale="en_US",
        )
        runtime = AgentRuntime.from_catalog(AgentCatalog(config))

        # No prompts_dir= and no prompt_builder= given: PipelineService must
        # build one from the runtime's configured path/locale instead of the
        # project's default "prompts" dir.
        service = PipelineService(tmp_path / "output", agent_runtime=runtime)
        dataset = Dataset(id="ds1", schema="CREATE TABLE t(x int);", documentation=None)

        manager = service.build_manager(dataset=dataset, db_connection=None)

        prompt_builder = manager._question_generator.prompt_builder
        assert prompt_builder.locale == "en_US"
        assert str(prompt_builder.loader.base_dir) == str(prompts_root)
