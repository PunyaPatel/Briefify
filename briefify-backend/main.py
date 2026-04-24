"""
main.py – Briefify FastAPI Server
==================================
Exposes the /api/v1/process-meeting endpoint that accepts an audio file,
runs the ML pipeline, extracts LLM insights, and returns structured JSON.
"""

import os
import tempfile
import traceback
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from ml_pipeline import process_audio_file
from llm_service import extract_insights

load_dotenv(override=True)

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

app = FastAPI(
    title="Briefify API",
    description="AI-Powered Meeting Insights – transcription, diarization & summarisation",
    version="0.1.0",
)

# CORS – allow the Next.js frontend on localhost:3000
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Allowed audio MIME types
ALLOWED_CONTENT_TYPES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/flac",
    "audio/mp4",
    "audio/x-m4a",
    "audio/webm",
    "video/webm",
}

MAX_FILE_SIZE_MB = 200


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/")
async def root():
    return {
        "service": "Briefify API",
        "version": "0.1.0",
        "docs": "/docs",
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.post("/api/v1/process-meeting")
async def process_meeting(file: UploadFile = File(...)):
    """
    Upload an audio file to be transcribed, diarized, and summarised.

    Returns
    -------
    JSON with keys:
        - executive_summary (str)
        - action_items (list)
        - diarized_transcript (list)
        - filename (str)
    """
    # ---- Validate content type ----
    content_type = file.content_type or ""
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported file type: {content_type}. "
                f"Accepted: {', '.join(sorted(ALLOWED_CONTENT_TYPES))}"
            ),
        )

    # ---- Read & validate size ----
    contents = await file.read()
    size_mb = len(contents) / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({size_mb:.1f} MB). Maximum is {MAX_FILE_SIZE_MB} MB.",
        )

    # ---- Write to a temp file for processing ----
    suffix = Path(file.filename).suffix if file.filename else ".wav"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        tmp.write(contents)
        tmp.flush()
        tmp.close()

        # ---- Run ML pipeline ----
        print(f"[Briefify] Processing '{file.filename}' ({size_mb:.1f} MB)…")
        diarized_segments = process_audio_file(tmp.name)

        # ---- Extract insights via LLM ----
        insights = extract_insights(diarized_segments)

        return {
            "filename": file.filename,
            "executive_summary": insights.get("executive_summary", ""),
            "action_items": insights.get("action_items", []),
            "diarized_transcript": diarized_segments,
            "engine": insights.get("engine", "cloud"),
        }

    except RuntimeError as exc:
        # Catch missing API key errors from pipeline/service modules
        raise HTTPException(status_code=503, detail=str(exc))

    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail=f"Processing failed: {str(exc)}",
        )

    finally:
        # Clean up temp file
        try:
            os.unlink(tmp.name)
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Entry point (for `python main.py`)
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )
