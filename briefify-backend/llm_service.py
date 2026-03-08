"""
llm_service.py – Briefify LLM Service
======================================
Local-first LLM architecture with secure cloud fallback.

Primary:  LM Studio (http://localhost:1234/v1) → qwen3.5-9b
Fallback: OpenAI Cloud → gpt-4o-mini

Takes diarized transcript segments and extracts:
  • A ≤200-word executive summary.
  • An owner-assigned action-item list.
"""

from __future__ import annotations

import os
import json
import logging
from typing import Optional, cast

import openai
from openai import OpenAI
from openai.types.chat import ChatCompletion
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("briefify.llm")

# ---------------------------------------------------------------------------
# Client singletons
# ---------------------------------------------------------------------------
_local_client: Optional[OpenAI] = None
_cloud_client: Optional[OpenAI] = None


def _get_local_client() -> OpenAI:
    """Return an OpenAI-compatible client pointed at LM Studio (localhost)."""
    global _local_client
    if _local_client is None:
        _local_client = OpenAI(
            base_url="http://localhost:1234/v1",
            api_key="lm-studio",          # LM Studio doesn't validate keys
            timeout=90.0,                 # 90-second timeout for local inference
        )
    return _local_client


def _get_cloud_client() -> OpenAI:
    """Return the standard OpenAI cloud client using OPENAI_API_KEY."""
    global _cloud_client
    if _cloud_client is None:
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key or api_key.startswith("your_"):
            raise RuntimeError(
                "OPENAI_API_KEY is not set. "
                "Please add a valid OpenAI API key to your .env file."
            )
        _cloud_client = OpenAI(api_key=api_key)
    return _cloud_client


# ---------------------------------------------------------------------------
# Prompt templates
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are Briefify, an AI meeting-insights assistant.
You will receive a diarized meeting transcript (speaker-labelled).
Respond with a JSON object containing exactly two keys:

1. "executive_summary" — A clear, professional summary of the meeting in
   200 words or fewer. Capture key decisions, topics discussed, and outcomes.

2. "action_items" — A JSON array of objects, each with:
   • "owner"       : The speaker name most responsible for the action.
   • "description" : A concise description of what needs to be done.
   • "deadline"    : An inferred or mentioned deadline, or "Not specified".

Return ONLY the JSON object. No markdown, no extra text.
"""


def _format_transcript_for_prompt(segments: list) -> str:
    """Format diarized segments into a readable transcript string."""
    lines = []
    for seg in segments:
        timestamp = f"[{seg['start']:.1f}s – {seg['end']:.1f}s]"
        lines.append(f"{timestamp} {seg['speaker']}: {seg['text']}")
    return "\n".join(lines)


def _build_messages(transcript_text: str) -> list:
    """Build the chat-completion messages list."""
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                "Here is the meeting transcript:\n\n"
                f"{transcript_text}\n\n"
                "Please extract the executive summary and action items."
            ),
        },
    ]


def _parse_response(raw: str) -> dict:
    """Parse the LLM's raw text response into structured JSON."""
    # Strip markdown code fences if present (common with local models)
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        # Remove opening fence (```json or ```)
        first_newline = cleaned.index("\n")
        cleaned = cleaned[first_newline + 1:]
    if cleaned.endswith("```"):
        cleaned = cleaned[:-3].strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        parsed = {
            "executive_summary": raw,
            "action_items": [],
        }
    return parsed


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def extract_insights(segments: list) -> dict:
    """
    Send the diarized transcript to an LLM and parse structured insights.

    Uses a local-first strategy:
      1. Try LM Studio (qwen3.5-9b) at localhost:1234
      2. Fall back to OpenAI cloud (gpt-4o-mini) on connection/timeout errors

    Parameters
    ----------
    segments : list[dict]
        Output of ml_pipeline.process_audio_file().

    Returns
    -------
    dict
        {
            "executive_summary": str,
            "action_items": [...],
            "engine": "local" | "cloud"
        }
    """
    transcript_text = _format_transcript_for_prompt(segments)
    messages = _build_messages(transcript_text)

    # ── Attempt 1: Local LM Studio ──────────────────────────────────────
    try:
        logger.info("Attempting local LLM (LM Studio / qwen3.5-9b)…")
        local_client = _get_local_client()

        response = cast(ChatCompletion, local_client.chat.completions.create(
            model="qwen/qwen3.5-9b",
            temperature=0.3,
            stream=False,
            messages=messages,
        ))

        raw = response.choices[0].message.content or ""
        parsed = _parse_response(raw)
        parsed["engine"] = "local"
        logger.info("✓ Local LLM responded successfully")
        return parsed

    except openai.APIConnectionError as exc:
        logger.warning(f"Local LLM connection failed: {exc}. Falling back to cloud.")

    except openai.APITimeoutError as exc:
        logger.warning(f"Local LLM timed out: {exc}. Falling back to cloud.")

    except Exception as exc:
        logger.warning(f"Local LLM error: {exc}. Falling back to cloud.")

    # ── Attempt 2: Cloud fallback (OpenAI) ──────────────────────────────
    logger.info("Using cloud fallback (OpenAI / gpt-4o-mini)…")
    cloud_client = _get_cloud_client()

    response = cast(ChatCompletion, cloud_client.chat.completions.create(
        model="gpt-4o-mini",
        temperature=0.3,
        stream=False,
        response_format={"type": "json_object"},
        messages=messages,
    ))

    raw = response.choices[0].message.content or ""
    parsed = _parse_response(raw)
    parsed["engine"] = "cloud"
    logger.info("✓ Cloud LLM responded successfully")
    return parsed
