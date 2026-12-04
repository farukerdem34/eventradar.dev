from types import SimpleNamespace

import pytest

from app.core.config import settings
from app.services import llm_client


class _FakeResponse:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")

    def json(self):
        return self._payload


def test_complete_json_uses_configured_endpoint_and_key(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "http://localhost:11434/v1/")
    monkeypatch.setattr(settings, "llm_model", "qwen2.5:7b")
    monkeypatch.setattr(settings, "llm_api_key", "")
    monkeypatch.setattr(settings, "llm_supports_json_mode", False)
    monkeypatch.setattr(settings, "llm_supports_vision", False)

    captured = {}

    def fake_post(url, json, headers, timeout):
        captured["url"] = url
        captured["json"] = json
        captured["headers"] = headers
        return _FakeResponse(
            200,
            {
                "choices": [
                    {"message": {"content": '```json\n{"is_event": true, "title": "Hackathon"}\n```'}}
                ]
            },
        )

    out = llm_client.complete_json("sys", "usr", images=["https://img/a.jpg"], post=fake_post)
    assert out == {"is_event": True, "title": "Hackathon"}
    assert captured["url"] == "http://localhost:11434/v1/chat/completions"
    assert "Authorization" not in captured["headers"]
    assert "response_format" not in captured["json"]
    assert captured["json"]["messages"][1]["content"] == "usr"


def test_complete_json_with_vision_and_api_key(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "https://api.example.com/v1")
    monkeypatch.setattr(settings, "llm_model", "gpt-4o-mini")
    monkeypatch.setattr(settings, "llm_api_key", "sk-test")
    monkeypatch.setattr(settings, "llm_supports_json_mode", True)
    monkeypatch.setattr(settings, "llm_supports_vision", True)

    captured = {}

    def fake_post(url, json, headers, timeout):
        captured["json"] = json
        captured["headers"] = headers
        return _FakeResponse(200, {"choices": [{"message": {"content": '{"ok": 1}'}}]})

    out = llm_client.complete_json("sys", "usr", images=["https://img/a.jpg"], post=fake_post)
    assert out == {"ok": 1}
    assert captured["headers"]["Authorization"] == "Bearer sk-test"
    assert captured["json"]["response_format"] == {"type": "json_object"}
    assert isinstance(captured["json"]["messages"][1]["content"], list)


def test_complete_json_raises_when_unconfigured(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "")
    monkeypatch.setattr(settings, "llm_model", "")
    with pytest.raises(llm_client.LLMNotConfigured):
        llm_client.complete_json("sys", "usr")


def test_complete_json_raises_on_bad_json(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "http://localhost:11434/v1")
    monkeypatch.setattr(settings, "llm_model", "m")
    monkeypatch.setattr(settings, "llm_max_retries", 0)

    def fake_post(url, json, headers, timeout):
        return _FakeResponse(200, {"choices": [{"message": {"content": "not json"}}]})

    with pytest.raises(llm_client.LLMError):
        llm_client.complete_json("sys", "usr", post=fake_post)


def test_complete_json_strips_think_block_and_trailing_text(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "http://localhost:11434/v1")
    monkeypatch.setattr(settings, "llm_model", "qwen2.5:7b-instruct")
    monkeypatch.setattr(settings, "llm_supports_json_mode", False)

    captured = {}

    def fake_post(url, json, headers, timeout):
        captured["json"] = json
        return _FakeResponse(
            200,
            {
                "choices": [
                    {
                        "message": {
                            "content": '<think>Analiz {"taslak": 1}</think>\n{"is_event": true, "title": "CTF"} Umarım yardımcı olur!'
                        }
                    }
                ]
            },
        )

    out = llm_client.complete_json("sys", "usr", post=fake_post)
    assert out == {"is_event": True, "title": "CTF"}
    assert captured["json"]["max_tokens"] == settings.llm_max_tokens


def test_complete_json_falls_back_when_json_mode_rejected(monkeypatch):
    monkeypatch.setattr(settings, "llm_base_url", "http://localhost:11434/v1")
    monkeypatch.setattr(settings, "llm_model", "gemma-2-9b-it")
    monkeypatch.setattr(settings, "llm_supports_json_mode", True)

    calls = []

    def fake_post(url, json, headers, timeout):
        calls.append("response_format" in json)
        if "response_format" in json:
            return _FakeResponse(400, {})
        return _FakeResponse(200, {"choices": [{"message": {"content": '{"ok": true}'}}]})

    out = llm_client.complete_json("sys", "usr", post=fake_post)
    assert out == {"ok": True}
    assert calls == [True, False]
