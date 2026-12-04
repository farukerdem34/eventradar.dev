"""OpenAI-compatible Instruct LLM client (any endpoint/model/key)."""

import json
import re
from typing import Any

import requests

from ..core.config import settings


class LLMNotConfigured(RuntimeError):
    pass


class LLMError(RuntimeError):
    pass


_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)


def is_configured() -> bool:
    return bool(settings.llm_base_url and settings.llm_model)


def _parse_json(text: str) -> dict[str, Any]:
    # Strip reasoning blocks emitted by thinking-instruct models.
    cleaned = _THINK_BLOCK_RE.sub("", text).strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", cleaned, re.DOTALL | re.IGNORECASE)
    if fenced:
        cleaned = fenced.group(1).strip()
    try:
        value = json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        if start == -1:
            raise LLMError("LLM returned no JSON object")
        try:
            value, _ = json.JSONDecoder().raw_decode(cleaned, start)
        except json.JSONDecodeError as exc:
            raise LLMError(f"LLM returned invalid JSON: {exc}") from exc
    if not isinstance(value, dict):
        raise LLMError("LLM JSON is not an object")
    return value


def complete_json(
    system: str,
    user: str,
    images: list[str] | None = None,
    *,
    post=requests.post,
) -> dict[str, Any]:
    """Call ``{LLM_BASE_URL}/chat/completions`` and return a parsed JSON object.

    Tuned for open-weight Instruct models: caps ``max_tokens``, strips fences and
    ``<think>`` blocks, and falls back if ``response_format`` is rejected.
    """
    if not is_configured():
        raise LLMNotConfigured("LLM_BASE_URL and LLM_MODEL must be set")

    content: Any = user
    if images and settings.llm_supports_vision:
        content = [{"type": "text", "text": user}] + [
            {"type": "image_url", "image_url": {"url": url}} for url in images
        ]
    payload: dict[str, Any] = {
        "model": settings.llm_model,
        "temperature": 0,
        "max_tokens": settings.llm_max_tokens,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": content},
        ],
    }
    if settings.llm_supports_json_mode:
        payload["response_format"] = {"type": "json_object"}
    headers = {"Content-Type": "application/json"}
    if settings.llm_api_key:
        headers["Authorization"] = f"Bearer {settings.llm_api_key}"
    url = settings.llm_base_url.rstrip("/") + "/chat/completions"

    last: Exception | None = None
    for _ in range(settings.llm_max_retries + 1):
        try:
            response = post(
                url, json=payload, headers=headers, timeout=settings.llm_timeout
            )
            if (
                "response_format" in payload
                and getattr(response, "status_code", 200) in (400, 422)
            ):
                payload.pop("response_format", None)
                response = post(
                    url, json=payload, headers=headers, timeout=settings.llm_timeout
                )
            response.raise_for_status()
            message = response.json()["choices"][0]["message"]["content"]
            return _parse_json(message)
        except (requests.RequestException, KeyError, IndexError, ValueError, LLMError) as exc:
            last = exc
    raise LLMError(str(last)) from last
