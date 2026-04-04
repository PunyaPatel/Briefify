# Briefify – Project Context

> **One-liner:** A full-stack AI meeting-insights application that transcribes audio, identifies speakers, and produces executive summaries + action items.

---

## 1. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│  Frontend  (Next.js 16 · TypeScript · Tailwind CSS v4)          │
│  http://localhost:3000                                          │
│                                                                 │
│  ┌──────────────┐    POST /api/v1/process-meeting               │
│  │  Upload Zone  │ ──────────────────────────────────►           │
│  │  (drag+drop)  │                                              │
│  └──────────────┘                                               │
│                                                                 │
│  Results:                                                       │
│   • Executive Summary (with engine badge: local/cloud)          │
│   • Action Items (owner-assigned, with deadlines)               │
│   • Full Diarized Transcript (collapsible, speaker-colored)     │
└─────────────────────────────────────────────────────────────────┘
           │
           ▼  HTTP (CORS: localhost:3000 → localhost:8000)
┌─────────────────────────────────────────────────────────────────┐
│  Backend  (FastAPI · Python 3.9 · Uvicorn)                      │
│  http://localhost:8000                                          │
│                                                                 │
│  main.py ──► ml_pipeline.py ──► llm_service.py                  │
│                                                                 │
│  ML Pipeline:                                                   │
│   • OpenAI Whisper (base) – transcription                       │
│   • Pyannote.audio 3.4 – speaker diarization                   │
│   • Segment merging by speaker midpoint                         │
│                                                                 │
│  LLM Service (local-first):                                     │
│   • Primary: LM Studio (localhost:1234) → qwen/qwen3.5-9b       │
│   • Fallback: OpenAI Cloud → gpt-4o-mini                       │
│   • Returns: { executive_summary, action_items[], engine }      │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Directory Structure

```
Briefify/
├── briefify-backend/
│   ├── .env                  # API keys (HF_AUTH_TOKEN, OPENAI_API_KEY)
│   ├── requirements.txt      # Python dependencies
│   ├── main.py               # FastAPI server, CORS, /api/v1/process-meeting
│   ├── ml_pipeline.py        # Whisper + Pyannote diarization pipeline
│   ├── llm_service.py        # Local-first LLM with cloud fallback
│   └── venv/                 # Python 3.9 virtual environment
│
├── briefify-frontend/
│   ├── src/
│   │   └── app/
│   │       ├── globals.css   # Tailwind v4 design system (@theme inline)
│   │       ├── layout.tsx    # Root layout + SEO metadata
│   │       └── page.tsx      # Main dashboard (single-page app)
│   ├── package.json
│   ├── next.config.ts
│   ├── tsconfig.json
│   └── postcss.config.mjs
│
└── context.md                # ← This file
```

---

## 3. Backend Details

### 3.1 Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| Runtime | Python | 3.9.6 |
| Framework | FastAPI | ≥0.115.0 |
| Server | Uvicorn | ≥0.30.0 |
| Transcription | OpenAI Whisper | latest (base model) |
| Diarization | Pyannote.audio | ≥3.3.0 |
| Audio processing | torchaudio | ≥2.0.0 |
| Deep learning | PyTorch | 2.8.0 |
| LLM SDK | OpenAI Python | ≥1.30.0 |

### 3.2 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | Service info + docs link |
| `GET` | `/health` | Health check |
| `POST` | `/api/v1/process-meeting` | Main endpoint – accepts audio file, returns insights |

### 3.3 POST `/api/v1/process-meeting`

**Request:**
- Multipart form data with field `file` (audio)
- Accepted MIME types: `audio/mpeg`, `audio/wav`, `audio/ogg`, `audio/flac`, `audio/mp4`, `audio/x-m4a`, `audio/webm`, `video/webm`
- Max file size: 200 MB

**Response (200 OK):**
```json
{
  "filename": "meeting.mp3",
  "executive_summary": "The team discussed...",
  "action_items": [
    {
      "owner": "SPEAKER_00",
      "description": "Draft the Q3 roadmap",
      "deadline": "Next Friday"
    }
  ],
  "diarized_transcript": [
    {
      "speaker": "SPEAKER_00",
      "start": 0.0,
      "end": 5.2,
      "text": "Hello everyone, let's begin."
    }
  ],
  "engine": "local"
}
```

**Error responses:** `413` (too large), `415` (bad MIME), `500` (processing error), `503` (missing API keys)

### 3.4 Module: `ml_pipeline.py`

- **Whisper model** is lazy-loaded as a singleton (`base` size by default)
- **Pyannote pipeline** is lazy-loaded; requires `HF_AUTH_TOKEN` env var with access to `pyannote/speaker-diarization-3.1`
- GPU auto-detection via `torch.cuda.is_available()`
- Speaker attribution uses the **midpoint** of each Whisper segment to determine the dominant speaker from the diarization timeline
- Consecutive segments from the same speaker are **collapsed** into one

### 3.5 Module: `llm_service.py` (Local-First Architecture)

**Dual-client strategy:**

1. **Primary – LM Studio (Local)**
   - Base URL: `http://localhost:1234/v1`
   - Model: `qwen/qwen3.5-9b`
   - Timeout: 90 seconds
   - API key: `"lm-studio"` (dummy; LM Studio doesn't validate)
   - No `response_format` (local models may not support structured output)
   - Includes markdown fence stripping for local model output

2. **Fallback – OpenAI Cloud**
   - Standard OpenAI SDK using `OPENAI_API_KEY`
   - Model: `gpt-4o-mini`
   - Uses `response_format: {"type": "json_object"}` for guaranteed JSON

**Fallback triggers:** `openai.APIConnectionError`, `openai.APITimeoutError`, and any general `Exception` from the local call.

**Prompt:** System prompt asks for a JSON object with `executive_summary` (≤200 words) and `action_items` (array of `{owner, description, deadline}`).

### 3.6 Environment Variables (`.env`)

| Variable | Required By | Description |
|----------|-------------|-------------|
| `HF_AUTH_TOKEN` | ml_pipeline.py | Hugging Face token with access to pyannote models |
| `OPENAI_API_KEY` | llm_service.py | OpenAI API key (used only if local LLM is unavailable) |

---

## 4. Frontend Details

### 4.1 Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| Framework | Next.js (App Router) | 16.2.9 |
| Language | TypeScript | ^5 |
| Styling | Tailwind CSS (v4) | ^4 |
| React | React | 19.2.4 |
| Build tool | Turbopack | bundled |

### 4.2 Design System (Tailwind v4 `@theme inline`)

| Token | Hex | Usage |
|-------|-----|-------|
| `--color-primary` | `#0B66C2` | CTA buttons, logo, active indicators, cloud badge |
| `--color-primary-light` | `#3B8DE0` | Hover states |
| `--color-primary-dark` | `#084E96` | Active/pressed states |
| `--color-success` | `#22C55E` | Checkmarks, insight highlights, local badge |
| `--color-success-light` | `#4ADE80` | Lighter success accents |
| `--color-success-dark` | `#16A34A` | Success text on light bg |
| `--color-metallic-light` | `#F3F5F7` | Card backgrounds |
| `--color-metallic` | `#E8ECF0` | Mid-tone surfaces |
| `--color-metallic-dark` | `#E2E8F0` | Borders, scrollbar |
| `--color-charcoal` | `#4B5563` | Body text |
| `--color-charcoal-light` | `#6B7280` | Secondary text |
| `--color-charcoal-dark` | `#374151` | Headings |

### 4.3 Custom Animations

| Class | Effect |
|-------|--------|
| `.animate-fade-in-up` | 500ms ease-out fade + translate(0, 16px→0) |
| `.animate-shimmer` | Gradient sweep across loading skeletons |
| `.animate-pulse-ring` | Breathing scale effect on processing icon |
| `.animate-spin-slow` | 3s linear rotation for spinner |
| `.stagger-children` | Children animate in with 50ms delay increments |
| `.glass` | Glassmorphism: `backdrop-filter: blur(12px)` |

### 4.4 Page Structure (`page.tsx`)

The app is a **single-page client component** (`"use client"`) with four states:

| State | UI |
|-------|----|
| `idle` | Hero text + drag-and-drop upload zone + feature pills |
| `uploading` | Animated spinner + shimmer progress bars + filename |
| `done` | Three result cards: Summary (with engine badge), Action Items, Transcript |
| `error` | Error message + retry button |

### 4.5 Key Components

| Component | Props | Description |
|-----------|-------|-------------|
| `BriefifyLogo` | — | Logo with gradient waveform icon |
| `UploadZone` | `onFileSelect, disabled` | Drag-and-drop + click file selector |
| `ProcessingState` | `filename` | Loading indicator with shimmer |
| `SummaryCard` | `summary, engine` | Executive summary + engine badge |
| `ActionItemsCard` | `items` | List with owner badges and deadlines |
| `TranscriptCard` | `segments` | Speaker-colored timeline (collapsible at 10) |
| `ErrorState` | `message, onRetry` | Error display with retry |

### 4.6 Engine Badge

Displayed as a pill in the `SummaryCard` header:
- **`engine === "local"`** → Green (`bg-success/10 text-success-dark`) → "Processed Locally"
- **`engine === "cloud"`** → Blue (`bg-primary/10 text-primary`) → "Processed via Cloud"

### 4.7 TypeScript Interfaces

```typescript
interface ActionItem {
  owner: string;
  description: string;
  deadline: string;
}

interface TranscriptSegment {
  speaker: string;
  start: number;
  end: number;
  text: string;
}

interface MeetingResult {
  filename: string;
  executive_summary: string;
  action_items: ActionItem[];
  diarized_transcript: TranscriptSegment[];
  engine: "local" | "cloud";
}
```

---

## 5. Data Flow

```
User drops audio file
        │
        ▼
Frontend (page.tsx)
  → FormData POST to http://localhost:8000/api/v1/process-meeting
        │
        ▼
Backend (main.py)
  → Validates MIME type and file size
  → Writes to temp file
        │
        ├──► ml_pipeline.py
        │      → Whisper transcribe (segments with timestamps)
        │      → Pyannote diarize (speaker-labeled time spans)
        │      → Merge: assign speaker to each segment via midpoint
        │      → Return: list of {speaker, start, end, text}
        │
        ├──► llm_service.py
        │      → Try LM Studio (localhost:1234) with qwen3.5-9b
        │      → On failure: fallback to OpenAI (gpt-4o-mini)
        │      → Return: {executive_summary, action_items[], engine}
        │
        ▼
  → Compose response JSON
  → Clean up temp file
        │
        ▼
Frontend receives JSON
  → Displays Summary (with engine badge), Action Items, Transcript
```

---

## 6. Running the Application

### Prerequisites
- macOS with Homebrew
- Python 3.9+
- Node.js 18+ (installed via `brew install node`)
- FFmpeg (for audio processing; installable via `brew install ffmpeg`)
- (Optional) LM Studio running on port 1234 with qwen/qwen3.5-9b loaded

### Backend
```bash
cd briefify-backend
source venv/bin/activate
# Edit .env with your real API keys
python main.py
# → http://localhost:8000
# → Swagger docs at http://localhost:8000/docs
```

### Frontend
```bash
cd briefify-frontend
npm run dev
# → http://localhost:3000
```

---

## 7. Environment Setup Checklist

- [ ] Set `HF_AUTH_TOKEN` in `briefify-backend/.env` (needs pyannote model access)
- [ ] Set `OPENAI_API_KEY` in `briefify-backend/.env` (cloud fallback)
- [ ] Accept pyannote model terms on Hugging Face:
  - https://huggingface.co/pyannote/speaker-diarization-3.1
  - https://huggingface.co/pyannote/segmentation-3.0
- [ ] (Optional) Install & run LM Studio with qwen3.5-9b for local inference

---

## 8. Known Considerations

| Item | Details |
|------|---------|
| Python version | 3.9.6 – uses `from __future__ import annotations` for type hint compatibility |
| First run | Whisper and Pyannote models download on first use (~1–2 GB) |
| torchaudio warning | Deprecation warning about `list_audio_backends` – harmless, will be removed in torchaudio 2.9 |
| Local LLM timeout | Set to 90s; increase if running large models on CPU |
| CORS | Only `http://localhost:3000` is whitelisted |
| Max upload | 200 MB (configurable in `main.py`) |
| Tailwind version | v4 – uses `@theme inline` (NOT tailwind.config.js) |
| PyTorch 2.6+ compat | Requires registering PyAnnote safe globals (`TorchVersion`, `Specifications`, `Problem`, `Resolution`) to load checkpoints under strict security settings |
| huggingface-hub | Fixed to `0.23.5` due to PyAnnote's usage of the deprecated `use_auth_token` argument |
| SpeechBrain patch | Patched `LazyModule.__getattr__` in `speechbrain.utils.importutils` to prevent backend connection crashes on traceback generation |
