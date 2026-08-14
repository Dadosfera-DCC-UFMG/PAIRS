"""Where the project's files live, independent of the working directory.

The backend is a package under ``backend/`` while the deployment files it
reads — ``agents_config.yaml``, ``logging_config.yaml`` — and the directories
it writes — ``output/``, ``logs/`` — stay at the repository root, next to
``docker-compose.yml``. Two roots therefore exist, and code that resolves a
path has to say which one it means:

- :func:`package_root` — ``backend/``, the directory holding ``pyproject.toml``
  and the package's own assets (``prompts/``).
- :func:`repo_root` — the repository root, holding the compose files, the
  configuration YAMLs and the runtime directories.

Both are derived from this file's location rather than from ``Path.cwd()``, so
``poetry run api`` behaves the same whether it is launched from the repository
root or from ``backend/``. Inside the container the two collapse into ``/app``,
which is exactly what the fallback below produces.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

# Files that only exist at the repository root. `docker-compose.yml` is the
# reliable marker: unlike `.git`, it survives an export of the tree, and unlike
# `README.md` it is not something a subdirectory is likely to have.
_REPO_MARKERS = ("docker-compose.yml", "agents_config.yaml")


@lru_cache(maxsize=1)
def package_root() -> Path:
    """The directory containing ``pyproject.toml`` (``backend/``)."""
    current = Path(__file__).resolve()
    for parent in current.parents:
        if (parent / "pyproject.toml").exists():
            return parent
    return Path.cwd()


@lru_cache(maxsize=1)
def repo_root() -> Path:
    """The repository root — the parent of :func:`package_root`, when it looks
    like one.

    Falls back to the package root, which is the correct answer inside the
    production image: the Dockerfile copies the backend into ``/app`` and the
    configuration YAMLs alongside it, so there is no separate parent.
    """
    package = package_root()
    for candidate in (package.parent, package):
        if any((candidate / marker).exists() for marker in _REPO_MARKERS):
            return candidate
    return package


def in_package(*parts: str) -> Path:
    """A path under the package root (e.g. the bundled ``prompts/``)."""
    return package_root().joinpath(*parts)


def in_repo(*parts: str) -> Path:
    """A path under the repository root (config files, ``output/``, ``logs/``)."""
    return repo_root().joinpath(*parts)


def resolve_under_package(path: str | Path) -> Path:
    """Resolve *path*, anchoring relative ones to the package root.

    Configuration carries relative paths like ``prompts_dir: prompts``. Those
    used to resolve against the working directory, which silently broke the
    moment the process was started from anywhere but the repository root.
    """
    candidate = Path(path)
    return candidate if candidate.is_absolute() else package_root() / candidate
