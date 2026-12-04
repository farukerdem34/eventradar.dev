"""Minimal OpenAI-compatible chat-completions client (any endpoint/model/key)."""

import json
import re
from typing import Any

import requests

from ..core.config import settings


class LLMNotConfigured(RuntimeError):
    pass


class LLMError(RuntimeError):
    pass


def is_configured() -> bool:
    return bool(settings.llm_base_url and settings.llm_model)


def _parse_json(text: str) -> dict:
    text = text.strip()
    fenced = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fenced:
        text = fenced.group(1).strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise LLMError("LLM returned no JSON object")
        try:
            value = json.loads(text[start : end + 1])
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

    ``images`` are URLs or ``data:`` URIs; sent only if LLM_SUPPORTS_VISION.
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
            response.raise_for_status()
            message = response.json()["choices"][0]["message"]["content"]
            return _parse_json(message)
        except (requests.RequestException, KeyError, IndexError, ValueError, LLMError) as exc:
            last = exc
    raise LLMError(str(last)) from last
