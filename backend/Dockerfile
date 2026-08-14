# syntax=docker/dockerfile:1
#
# Built with the *repository root* as context (see docker-compose.yml), not
# `backend/`: the image needs the package plus the deployment YAMLs that live
# at the root. Inside the image both collapse into /app, which is what
# util/paths.py's repo-root fallback expects.

# ---------------------------------------------------------------------------
# Shared base: interpreter, system libs and the Poetry-resolved dependencies.
# The dependency layer is installed before the source is copied so that editing
# code does not invalidate the (very expensive) torch/sentence-transformers
# install.
# ---------------------------------------------------------------------------
FROM python:3.12-slim AS base

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    POETRY_VERSION=2.1.3 \
    POETRY_VIRTUALENVS_CREATE=false \
    POETRY_NO_INTERACTION=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential \
        curl \
        libpq5 \
    && rm -rf /var/lib/apt/lists/*

RUN pip install "poetry==${POETRY_VERSION}"

WORKDIR /app

COPY backend/pyproject.toml backend/poetry.lock README.md ./

# --no-root: the project itself is installed in the stages below, once the
# source is actually present.
RUN --mount=type=cache,target=/root/.cache/pypoetry \
    poetry install --only main --no-root

# ---------------------------------------------------------------------------
# Development: source is bind-mounted by compose, so only the package metadata
# needs to be installed. Uvicorn reloads on change.
# ---------------------------------------------------------------------------
FROM base AS development

ENV API_RELOAD=1

COPY backend/ ./
COPY agents_config.yaml logging_config.yaml ./
RUN poetry install --only main

EXPOSE 8000
CMD ["uvicorn", "benchmark_generator.application.api.app:app", \
     "--host", "0.0.0.0", "--port", "8000", "--reload", \
     "--reload-dir", "/app/benchmark_generator"]

# ---------------------------------------------------------------------------
# Production: source baked into the image, no reloader, non-root user.
# ---------------------------------------------------------------------------
FROM base AS production

COPY backend/ ./
COPY agents_config.yaml logging_config.yaml ./
RUN poetry install --only main

RUN useradd --create-home --uid 10001 appuser \
    && mkdir -p /app/output /app/logs \
    && chown -R appuser:appuser /app
USER appuser

ENV BENCHMARK_OUTPUT_DIR=/app/output

EXPOSE 8000
CMD ["uvicorn", "benchmark_generator.application.api.app:app", \
     "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
