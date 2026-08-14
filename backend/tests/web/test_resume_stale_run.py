"""Bug regression: a run id remembered in the URL/localStorage that the API
no longer knows about (expired, storage moved) must be cleared from both
places on the very first failed lookup — otherwise every fresh page load
re-triggers the localStorage redirect, hits the same 404, forever.

Also regression: this must NOT call st.rerun() right after clear_run_id().
clear_run_id() renders a fire-and-forget iframe that removes the
localStorage entry client-side; an immediate rerun tears that iframe down
before its script runs in the browser, so the stale id never actually
clears — this raced in production and was invisible to Python-only tests
(no real browser executing the injected JS), which is why this test
asserts st.rerun() is NOT called on this path, not just that the state
looks right."""

from __future__ import annotations

from unittest.mock import MagicMock

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web.api_client import APIError
from benchmark_generator.application.web.steps import step1


def test_stale_run_id_clears_localstorage_and_url_and_toasts_without_rerun(monkeypatch):
    client = MagicMock()
    client.get_run.side_effect = APIError("No run with id r1", status_code=404)
    monkeypatch.setattr(step1, "get_client", lambda: client)

    clear_calls = []
    monkeypatch.setattr(step1, "clear_run_id", lambda: clear_calls.append(True))

    toasts = []
    monkeypatch.setattr(step1.st, "toast", lambda msg, **kw: toasts.append(msg))

    popped = []
    monkeypatch.setattr(
        step1.st, "query_params",
        type("QP", (), {"pop": lambda self, k, d=None: popped.append(k)})(),
    )
    rerun = MagicMock()
    monkeypatch.setattr(step1.st, "rerun", rerun)

    state = AppState(run_id="r1")

    still_showing = step1._render_resume(state)

    assert still_showing is False  # caller should fall through to setup form
    assert clear_calls == [True]
    assert state.run_id is None
    assert popped == ["run"]
    assert toasts and "perdida" in toasts[0]
    rerun.assert_not_called()


def test_render_falls_through_to_setup_form_after_clearing_stale_run(monkeypatch):
    """End-to-end through render(): a stale run_id must not dead-end the
    page — the setup form must show on the very same pass."""
    client = MagicMock()
    client.get_run.side_effect = APIError("No run with id r1", status_code=404)
    monkeypatch.setattr(step1, "get_client", lambda: client)
    monkeypatch.setattr(step1, "clear_run_id", lambda: None)
    monkeypatch.setattr(step1.st, "toast", lambda *a, **k: None)
    monkeypatch.setattr(
        step1.st, "query_params",
        type("QP", (), {"pop": lambda self, k, d=None: None})(),
    )
    monkeypatch.setattr(step1.st, "rerun", MagicMock())

    setup_form_calls = []
    monkeypatch.setattr(step1, "_render_setup_form", lambda state: setup_form_calls.append(state))

    state = AppState(run_id="r1")
    step1.render(state)

    assert len(setup_form_calls) == 1
