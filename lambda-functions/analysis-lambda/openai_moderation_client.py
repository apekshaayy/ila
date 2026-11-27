"""OpenAI Moderation API adapter for ILA."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any


OPENAI_API_URL = "https://api.openai.com/v1/moderations"
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "omni-moderation-latest")


CATEGORY_MAP = {
    "harassment": "harassment",
    "harassment/threatening": "harassment",
    "hate": "hate_speech",
    "hate/threatening": "hate_speech",
    "violence": "violence",
    "violence/graphic": "violence",
    "sexual": "sexual_content",
    "sexual/minors": "child_sexual_abuse",
    "self-harm": "self_harm",
    "self-harm/intent": "self_harm",
    "self-harm/instructions": "self_harm",
}


def _get_api_key() -> str:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is not configured")
    return api_key


def _extract_result(response: dict[str, Any]) -> dict[str, Any]:
    results = response.get("results")

    if not isinstance(results, list) or not results:
        raise RuntimeError("OpenAI returned no moderation result")

    result = results[0]

    if not isinstance(result, dict):
        raise RuntimeError("OpenAI returned an invalid moderation result")

    return result


def _map_categories(
    categories: dict[str, Any],
    category_scores: dict[str, Any],
) -> tuple[list[str], float]:
    mapped: list[str] = []
    highest_score = 0.0

    for openai_category, is_flagged in categories.items():
        if not is_flagged:
            continue

        ila_category = CATEGORY_MAP.get(openai_category)

        if not ila_category:
            continue

        if ila_category not in mapped:
            mapped.append(ila_category)

        try:
            score = float(category_scores.get(openai_category, 0.0))
        except (TypeError, ValueError):
            score = 0.0

        highest_score = max(highest_score, score)

    return mapped, highest_score


def call_openai_moderation(text: str) -> dict[str, Any]:
    """Moderate text and return a result in ILA's expected schema."""

    payload = {
        "model": OPENAI_MODEL,
        "input": text,
    }

    request = urllib.request.Request(
        OPENAI_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {_get_api_key()}",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            raw_response = json.loads(
                response.read().decode("utf-8")
            )

    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(
            f"OpenAI Moderation API returned HTTP {exc.code}: {body}"
        ) from exc

    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"Could not connect to OpenAI Moderation API: {exc.reason}"
        ) from exc

    result = _extract_result(raw_response)

    flagged = result.get("flagged") is True
    categories = result.get("categories", {})
    category_scores = result.get("category_scores", {})

    if not isinstance(categories, dict):
        categories = {}

    if not isinstance(category_scores, dict):
        category_scores = {}

    ila_categories, highest_score = _map_categories(
        categories,
        category_scores,
    )

    if flagged:
        decision = "rejected"
        confidence = highest_score
        severity = "high" if ila_categories else "medium"
        reason = "OpenAI moderation detected potentially unsafe content."
        escalate = True

    else:
        decision = "approved"
        confidence = max(0.0, 1.0 - highest_score)
        severity = "low"
        reason = "No supported moderation violation was detected."
        escalate = False

    return {
        "decision": decision,
        "confidence": confidence,
        "categories": ila_categories,
        "severity": severity,
        "reason": reason,
        "escalate": escalate,
    }