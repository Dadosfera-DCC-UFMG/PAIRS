"""Bug regression: the default output dir must not depend on the process's
launch cwd — otherwise restarting the API from a different shell/directory
silently points at a different benchmark.db, looking like lost data."""

from __future__ import annotations

from pathlib import Path

from benchmark_generator.application.api import dependencies
from benchmark_generator.util.paths import package_root, repo_root


def test_default_output_dir_is_anchored_to_repo_root(monkeypatch):
    """``output/`` lives at the repository root, beside the compose files —
    not under ``backend/``, where the package itself sits."""
    monkeypatch.delenv("BENCHMARK_OUTPUT_DIR", raising=False)
    monkeypatch.chdir("/tmp")

    result = dependencies._output_dir()

    assert result == repo_root() / "output"
    assert (package_root() / "pyproject.toml").exists()
    assert (repo_root() / "docker-compose.yml").exists()


def test_default_output_dir_is_stable_across_different_cwds(monkeypatch, tmp_path):
    monkeypatch.delenv("BENCHMARK_OUTPUT_DIR", raising=False)

    monkeypatch.chdir("/tmp")
    from_tmp = dependencies._output_dir()

    monkeypatch.chdir(tmp_path)
    from_tmp_path = dependencies._output_dir()

    assert from_tmp == from_tmp_path


def test_explicit_env_var_is_honored_as_given(monkeypatch):
    monkeypatch.setenv("BENCHMARK_OUTPUT_DIR", "custom_output")

    assert dependencies._output_dir() == Path("custom_output")
