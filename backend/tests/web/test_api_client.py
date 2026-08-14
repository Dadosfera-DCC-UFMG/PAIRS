"""APIClient: thin HTTP wrapper — tests fake the transport (no real server,
no new test dependency) and pin the error-surfacing contract the UI relies on."""

from __future__ import annotations

import json as json_module

import pytest
import requests

from benchmark_generator.application.web.api_client import APIClient, APIError


class FakeResponse:
    def __init__(self, status_code: int, body=None, text: str = ""):
        self.status_code = status_code
        self.ok = 200 <= status_code < 300
        self._body = body
        self.text = text if text else (json_module.dumps(body) if body is not None else "")
        self.content = self.text.encode()

    def json(self):
        if self._body is None:
            raise ValueError("no json body")
        return self._body


@pytest.fixture
def client() -> APIClient:
    return APIClient(base_url="http://fake")


def _mock_request(client: APIClient, monkeypatch, response: FakeResponse):
    captured = {}

    def fake(method, url, timeout=None, **kwargs):
        captured["method"] = method
        captured["url"] = url
        captured["kwargs"] = kwargs
        return response

    monkeypatch.setattr(client._session, "request", fake)
    return captured


def test_successful_get_returns_json(client: APIClient, monkeypatch):
    _mock_request(client, monkeypatch, FakeResponse(200, body={"id": "r1"}))

    result = client.get_run("r1")

    assert result == {"id": "r1"}


def test_204_returns_none(client: APIClient, monkeypatch):
    _mock_request(client, monkeypatch, FakeResponse(204))

    assert client.delete_question("r1", "q1") is None


def test_error_response_raises_with_detail_message(client: APIClient, monkeypatch):
    _mock_request(client, monkeypatch, FakeResponse(404, body={"detail": "No run with id r1"}))

    with pytest.raises(APIError) as exc_info:
        client.get_run("r1")

    assert exc_info.value.message == "No run with id r1"
    assert exc_info.value.status_code == 404


def test_error_response_without_json_body_uses_raw_text(client: APIClient, monkeypatch):
    _mock_request(client, monkeypatch, FakeResponse(500, text="internal error"))

    with pytest.raises(APIError) as exc_info:
        client.get_run("r1")

    assert exc_info.value.message == "internal error"


def test_connection_error_raises_friendly_apierror(client: APIClient, monkeypatch):
    def raise_connection_error(*args, **kwargs):
        raise requests.exceptions.ConnectionError("refused")

    monkeypatch.setattr(client._session, "request", raise_connection_error)

    with pytest.raises(APIError) as exc_info:
        client.get_run("r1")

    assert "fake" in exc_info.value.message
    assert "conectar" in exc_info.value.message


def test_timeout_raises_apierror(client: APIClient, monkeypatch):
    def raise_timeout(*args, **kwargs):
        raise requests.exceptions.Timeout()

    monkeypatch.setattr(client._session, "request", raise_timeout)

    with pytest.raises(APIError):
        client.get_run("r1")


def test_create_run_sends_expected_payload(client: APIClient, monkeypatch):
    captured = _mock_request(client, monkeypatch, FakeResponse(201, body={"id": "r1"}))

    client.create_run(
        dataset_id="ds1", ddl="CREATE TABLE t(x int);", documentation="d",
        db_host="h", db_port=5432, db_name="d", db_user="u", db_password="pw",
    )

    assert captured["method"] == "POST"
    assert captured["url"] == "http://fake/runs"
    assert captured["kwargs"]["json"]["dataset_id"] == "ds1"
    assert captured["kwargs"]["json"]["db_password"] == "pw"


def test_list_sqls_passes_include_rejected_as_query_param(client: APIClient, monkeypatch):
    captured = _mock_request(client, monkeypatch, FakeResponse(200, body=[]))

    client.list_sqls("r1", include_rejected=False)

    assert captured["kwargs"]["params"] == {"include_rejected": False}


def test_base_url_trailing_slash_is_stripped():
    client = APIClient(base_url="http://fake/")
    assert client.base_url == "http://fake"


def test_update_question_patches_only_given_fields(client: APIClient, monkeypatch):
    captured = _mock_request(client, monkeypatch, FakeResponse(200, body={}))

    client.update_question("r1", "q1", sql="SELECT 1")

    assert captured["kwargs"]["json"] == {"sql": "SELECT 1"}
