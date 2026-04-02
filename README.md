# Briefify 🎙️

> **A full-stack AI meeting-insights application that transcribes audio, identifies speakers, and produces executive summaries with actionable items.**

Briefify is a powerful, local-first meeting transcription and analysis tool. It processes large audio files, performs speaker diarization, transcribes the conversation, and leverages Large Language Models (LLMs) to extract key takeaways and assigned action items.

## 🚀 Features

- **High-Accuracy Transcription**: Powered by OpenAI's Whisper model.
- **Speaker Diarization**: Uses Pyannote.audio to identify "who spoke when."
- **Local-First LLM Architecture**: Default inference via local LM Studio (e.g., `qwen3.5-9b`) to ensure absolute data privacy, with seamless automatic fallback to OpenAI Cloud APIs if the local model is unavailable.
- **Modern UI/UX**: Built with Next.js 16 App Router, TypeScript, and Tailwind CSS v4, featuring glassmorphism, drag-and-drop uploads, and dynamic loading states.

## 🏗️ Architecture

```mermaid
graph TD
    A[Frontend: Next.js 16 + Tailwind v4] -->|POST Audio (up to 200MB)| B(FastAPI Backend)
    B --> C{ML Pipeline}
    C -->|Transcription| D[OpenAI Whisper]
    C -->|Diarization| E[Pyannote.audio]
    D --> F[Segment Merging via Midpoint Attribution]
    E --> F
    F --> G{LLM Service}
    G -->|Primary| H[Local LLM via LM Studio]
    G -->|Fallback| I[OpenAI Cloud GPT-4o-mini]
    H --> J[JSON Output: Summary & Action Items]
    I --> J
    J --> B
    B -->|HTTP 200| A
```

## 🛠️ Technology Stack

| Domain | Technology |
|---|---|
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| **Backend** | Python 3.9, FastAPI, Uvicorn |
| **Machine Learning** | PyTorch, OpenAI Whisper (Transcription), Pyannote (Diarization) |
| **Generative AI** | OpenAI SDK, LM Studio API |

## 🚦 Getting Started

### Prerequisites
- Python 3.9+
- Node.js 18+
- FFmpeg (for audio processing)
- *(Optional but recommended)* LM Studio running on port 1234

### 1. Clone & Setup Backend
```bash
cd briefify-backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Copy environment variables and insert your tokens
cp .env.example .env
```
*Note: You must obtain a Hugging Face Auth Token and accept the Pyannote model terms to run speaker diarization.*

### 2. Start Backend Server
```bash
python main.py
# Server will run on http://localhost:8000
```

### 3. Start Frontend App
Open a new terminal window:
```bash
cd briefify-frontend
npm install
npm run dev
# App will run on http://localhost:3000
```

## 🔒 Privacy & Security

Briefify is designed with enterprise privacy in mind. By keeping the LLM inference local via LM Studio, your sensitive meeting audio and transcriptions never leave your infrastructure unless specifically configured to use the OpenAI fallback API. 

## 📝 License
This project is for demonstration and personal portfolio use.
