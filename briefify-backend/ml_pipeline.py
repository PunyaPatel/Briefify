"""
ml_pipeline.py – Briefify ML Pipeline
======================================
Handles local Whisper transcription and Pyannote.audio speaker diarization,
then merges timestamps into a single diarized transcript.
"""

import os
import tempfile
from pathlib import Path

import whisper
import torch
import torchaudio
from pyannote.audio import Pipeline as DiarizationPipeline
from dotenv import load_dotenv

load_dotenv(override=True)

# Configure PyTorch 2.6+ to allow loading serialized pyannote models safely
import torch.torch_version
import pyannote.audio.core.task
torch.serialization.add_safe_globals([
    torch.torch_version.TorchVersion,
    pyannote.audio.core.task.Specifications,
    pyannote.audio.core.task.Problem,
    pyannote.audio.core.task.Resolution,
])

# ---------------------------------------------------------------------------
# Model singletons (loaded once, reused across requests)
# ---------------------------------------------------------------------------
_whisper_model = None
_diarization_pipeline = None


def _get_whisper_model(model_size: str = "base"):
    """Lazy-load the Whisper model."""
    global _whisper_model
    if _whisper_model is None:
        print(f"[Briefify] Loading Whisper model ({model_size})…")
        _whisper_model = whisper.load_model(model_size)
        print("[Briefify] Whisper model loaded ✓")
    return _whisper_model


def _get_diarization_pipeline():
    """Lazy-load the Pyannote speaker-diarization pipeline."""
    global _diarization_pipeline
    if _diarization_pipeline is None:
        hf_token = os.getenv("HF_AUTH_TOKEN")
        if not hf_token or hf_token.startswith("your_"):
            raise RuntimeError(
                "HF_AUTH_TOKEN is not set. "
                "Please add a valid Hugging Face token to your .env file."
            )
        print("[Briefify] Loading Pyannote diarization pipeline…")
        _diarization_pipeline = DiarizationPipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=hf_token,
        )
        # Move to GPU if available
        if torch.cuda.is_available():
            _diarization_pipeline.to(torch.device("cuda"))
        print("[Briefify] Diarization pipeline loaded ✓")
    return _diarization_pipeline


# ---------------------------------------------------------------------------
# Core functions
# ---------------------------------------------------------------------------

def transcribe_audio(file_path: str) -> dict:
    """
    Transcribe an audio file with Whisper and return the result dict
    containing word-level (or segment-level) timestamps.
    """
    model = _get_whisper_model()
    result = model.transcribe(file_path, verbose=False)
    return result


def diarize_audio(file_path: str):
    """
    Run speaker diarization on an audio file and return a pyannote
    Annotation object with speaker-labeled time segments.
    """
    pipeline = _get_diarization_pipeline()
    diarization = pipeline(file_path)
    return diarization


def _find_speaker_at(diarization, timestamp: float) -> str:
    """Return the speaker label active at a given timestamp."""
    for turn, _, speaker in diarization.itertracks(yield_label=True):
        if turn.start <= timestamp <= turn.end:
            return speaker
    return "UNKNOWN"


def merge_transcript_and_diarization(
    whisper_result: dict,
    diarization,
) -> list[dict]:
    """
    Merge Whisper segments with diarization speaker labels.

    Returns a list of dicts:
        [
            {
                "speaker": "SPEAKER_00",
                "start": 0.0,
                "end": 5.2,
                "text": "Hello everyone, let's begin."
            },
            …
        ]
    """
    merged_segments: list[dict] = []

    for segment in whisper_result.get("segments", []):
        start = segment["start"]
        end = segment["end"]
        text = segment["text"].strip()

        # Use the midpoint to determine the dominant speaker
        midpoint = (start + end) / 2.0
        speaker = _find_speaker_at(diarization, midpoint)

        # Collapse consecutive segments from the same speaker
        if merged_segments and merged_segments[-1]["speaker"] == speaker:
            merged_segments[-1]["end"] = end
            merged_segments[-1]["text"] += " " + text
        else:
            merged_segments.append(
                {
                    "speaker": speaker,
                    "start": round(start, 2),
                    "end": round(end, 2),
                    "text": text,
                }
            )

    return merged_segments


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def process_audio_file(file_path: str) -> list[dict]:
    """
    Full pipeline: transcribe → diarize → merge.

    Parameters
    ----------
    file_path : str
        Path to the audio file on disk.

    Returns
    -------
    list[dict]
        Diarized transcript segments.
    """
    whisper_result = transcribe_audio(file_path)
    diarization = diarize_audio(file_path)
    merged = merge_transcript_and_diarization(whisper_result, diarization)
    return merged
