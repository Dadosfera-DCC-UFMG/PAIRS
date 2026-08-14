"""Bug regression: syncing the wizard stage while a run is only *referenced*
(URL has ?run=, resume not submitted yet) must not stomp its real persisted
stage back to "setup" — that stranded resumed sessions on step 2 no matter
how far they'd actually gotten (see web_app._sync_run_stage)."""

from __future__ import annotations

from unittest.mock import MagicMock

from benchmark_generator.application.shared.state import AppState
from benchmark_generator.application.web import web_app


def test_does_not_sync_while_not_yet_connected(monkeypatch):
    client = MagicMock()
    monkeypatch.setattr(web_app, "get_client", lambda: client)
    state = AppState(run_id="r1", run=None)  # url has ?run=, resume not submitted
    assert not state.is_connected

    web_app._sync_run_stage(state, step=1)

    client.set_run_stage.assert_not_called()


def test_syncs_once_connected(monkeypatch):
    client = MagicMock()
    monkeypatch.setattr(web_app, "get_client", lambda: client)
    state = AppState(run_id="r1", run={"id": "r1", "stage": "paraphrase"})
    assert state.is_connected

    web_app._sync_run_stage(state, step=5)

    client.set_run_stage.assert_called_once_with("r1", "paraphrase")


def test_no_run_id_does_not_sync(monkeypatch):
    client = MagicMock()
    monkeypatch.setattr(web_app, "get_client", lambda: client)
    state = AppState()

    web_app._sync_run_stage(state, step=3)

    client.set_run_stage.assert_not_called()
