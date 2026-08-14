"""FastAPI entrypoint over PipelineService — the same headless core the
Streamlit wizard drives, exposed as HTTP.

Run with: ``uvicorn benchmark_generator.application.api.app:app``
"""

from __future__ import annotations

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from benchmark_generator.application.api.routers import (
    agent_configurations,
    export,
    jobs,
    personas,
    questions,
    runs,
    sqls,
)

app = FastAPI(title="Benchmark Generator API", version="1.0.0")


def _allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(runs.router)
app.include_router(questions.router)
app.include_router(sqls.router)
app.include_router(personas.router)
app.include_router(jobs.router)
app.include_router(export.router)
app.include_router(agent_configurations.router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
