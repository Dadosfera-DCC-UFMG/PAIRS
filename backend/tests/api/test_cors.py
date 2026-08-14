"""The React frontend runs on a different origin (Vite dev server) than the
API — without CORS the browser blocks every request. See
docs/architecture.md for the two-frontend layout."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_allowed_origin_gets_cors_header(client: TestClient):
    resp = client.get("/health", headers={"Origin": "http://localhost:5173"})

    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_disallowed_origin_gets_no_cors_header(client: TestClient):
    resp = client.get("/health", headers={"Origin": "http://evil.example.com"})

    assert "access-control-allow-origin" not in resp.headers


def test_allowed_origins_reads_comma_separated_env_var(monkeypatch):
    from benchmark_generator.application.api.app import _allowed_origins

    monkeypatch.setenv("ALLOWED_ORIGINS", "http://a.example, http://b.example")

    assert _allowed_origins() == ["http://a.example", "http://b.example"]
