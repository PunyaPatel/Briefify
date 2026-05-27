"use client";

import { useState, useRef, useCallback } from "react";

/* =======================================================================
   Types
   ======================================================================= */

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

type AppState = "idle" | "uploading" | "done" | "error";

/* =======================================================================
   Helpers
   ======================================================================= */

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0");
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

/** Map speaker IDs like "SPEAKER_00" to friendly labels */
const SPEAKER_COLORS: Record<string, string> = {};
const PALETTE = [
  "bg-primary/10 text-primary",
  "bg-success/10 text-success-dark",
  "bg-amber-100 text-amber-700",
  "bg-purple-100 text-purple-700",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
];
function speakerStyle(speaker: string): string {
  if (!SPEAKER_COLORS[speaker]) {
    const idx = Object.keys(SPEAKER_COLORS).length % PALETTE.length;
    SPEAKER_COLORS[speaker] = PALETTE[idx];
  }
  return SPEAKER_COLORS[speaker];
}

/* =======================================================================
   Sub-components
   ======================================================================= */

function BriefifyLogo() {
  return (
    <div className="flex items-center gap-3">
      {/* Waveform icon */}
      <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-success flex items-center justify-center shadow-lg shadow-primary/20">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2"
          strokeLinecap="round"
          className="drop-shadow-sm"
        >
          <path d="M2 12h2l3-9 4 18 4-12 3 6h4" />
        </svg>
      </div>
      <div>
        <h1 className="text-xl font-bold text-primary tracking-tight">
          Briefify
        </h1>
        <p className="text-[11px] text-charcoal-light tracking-wide -mt-0.5">
          AI-Powered Meeting Insights
        </p>
      </div>
    </div>
  );
}

/* ------- Upload Zone ------- */

function UploadZone({
  onFileSelect,
  disabled,
}: {
  onFileSelect: (file: File) => void;
  disabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (disabled) return;
      const file = e.dataTransfer.files?.[0];
      if (file) onFileSelect(file);
    },
    [disabled, onFileSelect]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) onFileSelect(file);
    },
    [onFileSelect]
  );

  return (
    <div
      id="upload-zone"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      className={`
        relative cursor-pointer rounded-2xl border-2 border-dashed
        transition-all duration-300 ease-out
        p-10 text-center group
        ${
          dragOver
            ? "drop-zone-active"
            : "border-metallic-dark hover:border-primary/40 hover:bg-primary/[0.02]"
        }
        ${disabled ? "opacity-50 pointer-events-none" : ""}
      `}
    >
      {/* Decorative gradient orb */}
      <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
        <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-gradient-to-br from-primary/5 to-success/5 blur-3xl transition-opacity duration-500 opacity-0 group-hover:opacity-100" />
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleChange}
        id="audio-file-input"
      />

      <div className="relative z-10 flex flex-col items-center gap-4">
        {/* Upload icon */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-metallic-light to-metallic-dark flex items-center justify-center group-hover:from-primary/10 group-hover:to-success/10 transition-all duration-300 shadow-sm">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-charcoal-light group-hover:text-primary transition-colors duration-300"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>

        <div>
          <p className="font-semibold text-charcoal-dark text-[15px]">
            Drop your meeting recording here
          </p>
          <p className="text-sm text-charcoal-light mt-1">
            or{" "}
            <span className="text-primary font-medium underline underline-offset-2 decoration-primary/30">
              browse files
            </span>{" "}
            · MP3, WAV, M4A, OGG, FLAC
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------- Processing Indicator ------- */

function ProcessingState({ filename }: { filename: string }) {
  return (
    <div className="animate-fade-in-up rounded-2xl bg-white border border-card-border p-8 text-center shadow-sm">
      {/* Spinner */}
      <div className="relative mx-auto w-20 h-20 mb-6">
        <div className="absolute inset-0 rounded-full border-4 border-metallic-dark" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-primary animate-spin-slow" />
        <div className="absolute inset-2 rounded-full bg-gradient-to-br from-primary/5 to-success/5 flex items-center justify-center">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-primary animate-pulse-ring"
          >
            <path d="M2 12h2l3-9 4 18 4-12 3 6h4" />
          </svg>
        </div>
      </div>

      <h3 className="text-lg font-semibold text-charcoal-dark">
        Processing your meeting…
      </h3>
      <p className="text-sm text-charcoal-light mt-2 max-w-md mx-auto">
        Transcribing <span className="font-medium text-primary">{filename}</span>{" "}
        with Whisper, identifying speakers, and extracting insights.
      </p>

      {/* Progress shimmer bars */}
      <div className="mt-6 max-w-xs mx-auto space-y-2">
        <div className="h-2 rounded-full animate-shimmer" />
        <div className="h-2 rounded-full animate-shimmer w-4/5 mx-auto" style={{ animationDelay: "0.3s" }} />
        <div className="h-2 rounded-full animate-shimmer w-3/5 mx-auto" style={{ animationDelay: "0.6s" }} />
      </div>
    </div>
  );
}

/* ------- Executive Summary Card ------- */

function SummaryCard({ summary, engine }: { summary: string; engine: "local" | "cloud" }) {
  return (
    <section
      id="executive-summary"
      className="animate-fade-in-up rounded-2xl bg-white border border-card-border p-6 shadow-sm hover:shadow-md transition-shadow duration-300"
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-primary"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-charcoal-dark">
          Executive Summary
        </h2>
        {/* Engine badge */}
        <span
          id="engine-badge"
          className={`ml-auto text-[11px] font-semibold px-3 py-1 rounded-full inline-flex items-center gap-1.5 transition-colors duration-200 ${
            engine === "local"
              ? "bg-success/10 text-success-dark"
              : "bg-primary/10 text-primary"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              engine === "local" ? "bg-success" : "bg-primary"
            }`}
          />
          {engine === "local" ? "Processed Locally" : "Processed via Cloud"}
        </span>
      </div>
      <p className="text-[15px] leading-relaxed text-charcoal whitespace-pre-line">
        {summary}
      </p>
    </section>
  );
}

/* ------- Action Items Card ------- */

function ActionItemsCard({ items }: { items: ActionItem[] }) {
  return (
    <section
      id="action-items"
      className="animate-fade-in-up rounded-2xl bg-white border border-card-border p-6 shadow-sm hover:shadow-md transition-shadow duration-300"
      style={{ animationDelay: "0.1s" }}
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl bg-success/10 flex items-center justify-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-success"
          >
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-charcoal-dark">
          Action Items
        </h2>
        <span className="ml-auto text-xs font-medium bg-success/10 text-success-dark px-2.5 py-1 rounded-full">
          {items.length} item{items.length !== 1 ? "s" : ""}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-charcoal-light italic">
          No action items were identified.
        </p>
      ) : (
        <ul className="space-y-3 stagger-children">
          {items.map((item, i) => (
            <li
              key={i}
              className="flex items-start gap-3 p-3 rounded-xl bg-metallic-light/60 hover:bg-metallic/60 transition-colors duration-200"
            >
              {/* Checkmark */}
              <div className="mt-0.5 w-5 h-5 rounded-full bg-success/15 flex items-center justify-center flex-shrink-0">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  className="text-success"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[14px] text-charcoal-dark leading-snug">
                  {item.description}
                </p>
                <div className="flex flex-wrap gap-2 mt-1.5">
                  <span className="inline-flex items-center text-xs font-medium text-primary bg-primary/8 px-2 py-0.5 rounded-md">
                    👤 {item.owner}
                  </span>
                  <span className="inline-flex items-center text-xs text-charcoal-light">
                    📅 {item.deadline}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------- Full Transcript Card ------- */

function TranscriptCard({ segments }: { segments: TranscriptSegment[] }) {
  const [expanded, setExpanded] = useState(false);
  const displayed = expanded ? segments : segments.slice(0, 10);

  return (
    <section
      id="diarized-transcript"
      className="animate-fade-in-up rounded-2xl bg-white border border-card-border p-6 shadow-sm hover:shadow-md transition-shadow duration-300"
      style={{ animationDelay: "0.2s" }}
    >
      <div className="flex items-center gap-3 mb-4">
        <div className="w-9 h-9 rounded-xl bg-metallic flex items-center justify-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="text-charcoal"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-charcoal-dark">
          Full Diarized Transcript
        </h2>
        <span className="ml-auto text-xs font-medium bg-metallic text-charcoal px-2.5 py-1 rounded-full">
          {segments.length} segment{segments.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="space-y-2 font-mono text-[13px]">
        {displayed.map((seg, i) => (
          <div
            key={i}
            className="flex gap-3 p-3 rounded-xl hover:bg-metallic-light/50 transition-colors duration-150"
          >
            <span className="text-[11px] text-charcoal-light whitespace-nowrap pt-0.5 tabular-nums">
              {formatTime(seg.start)}
            </span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap h-fit ${speakerStyle(
                seg.speaker
              )}`}
            >
              {seg.speaker}
            </span>
            <span className="text-charcoal font-sans text-[14px] leading-relaxed flex-1">
              {seg.text}
            </span>
          </div>
        ))}
      </div>

      {segments.length > 10 && (
        <button
          id="toggle-transcript-btn"
          onClick={() => setExpanded(!expanded)}
          className="mt-4 w-full py-2.5 rounded-xl text-sm font-medium text-primary bg-primary/5 hover:bg-primary/10 transition-colors duration-200"
        >
          {expanded
            ? "Show less ↑"
            : `Show all ${segments.length} segments ↓`}
        </button>
      )}
    </section>
  );
}

/* ------- Error State ------- */

function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="animate-fade-in-up rounded-2xl bg-white border border-rose-200 p-8 text-center shadow-sm">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 flex items-center justify-center mb-4">
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-rose-500"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="15" y1="9" x2="9" y2="15" />
          <line x1="9" y1="9" x2="15" y2="15" />
        </svg>
      </div>
      <h3 className="text-lg font-semibold text-charcoal-dark">
        Processing Failed
      </h3>
      <p className="text-sm text-charcoal-light mt-2 max-w-md mx-auto">
        {message}
      </p>
      <button
        id="retry-btn"
        onClick={onRetry}
        className="mt-5 px-6 py-2.5 rounded-xl text-sm font-medium text-white bg-primary hover:bg-primary-dark transition-colors duration-200 shadow-sm shadow-primary/20"
      >
        Try again
      </button>
    </div>
  );
}

/* =======================================================================
   Main Page
   ======================================================================= */

export default function Home() {
  const [state, setState] = useState<AppState>("idle");
  const [result, setResult] = useState<MeetingResult | null>(null);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");

  const handleUpload = useCallback(async (file: File) => {
    setState("uploading");
    setFileName(file.name);
    setResult(null);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch(
        "http://localhost:8000/api/v1/process-meeting",
        {
          method: "POST",
          body: formData,
        }
      );

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(
          body?.detail || `Server responded with ${res.status}`
        );
      }

      const data: MeetingResult = await res.json();
      setResult(data);
      setState("done");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(msg);
      setState("error");
    }
  }, []);

  const handleRetry = useCallback(() => {
    setState("idle");
    setResult(null);
    setError("");
    setFileName("");
  }, []);

  return (
    <div className="flex-1 flex flex-col">
      {/* ---- Header ---- */}
      <header className="glass sticky top-0 z-50 border-b border-card-border/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <BriefifyLogo />
          {state === "done" && (
            <button
              id="new-upload-btn"
              onClick={handleRetry}
              className="text-sm font-medium text-primary hover:text-primary-dark transition-colors duration-200 flex items-center gap-1.5"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="rotate-0"
              >
                <polyline points="1 4 1 10 7 10" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
              New Upload
            </button>
          )}
        </div>
      </header>

      {/* ---- Main Content ---- */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* Hero / Upload area */}
        {state === "idle" && (
          <div className="animate-fade-in-up">
            <div className="text-center mb-8">
              <h2 className="text-3xl sm:text-4xl font-bold text-charcoal-dark tracking-tight">
                Turn meetings into
                <span className="bg-gradient-to-r from-primary to-success bg-clip-text text-transparent">
                  {" "}
                  actionable insights
                </span>
              </h2>
              <p className="mt-3 text-charcoal-light text-[15px] max-w-lg mx-auto">
                Upload a recording and Briefify will transcribe, identify speakers,
                summarise, and extract action items — automatically.
              </p>
            </div>
            <div className="max-w-2xl mx-auto">
              <UploadZone
                onFileSelect={handleUpload}
                disabled={false}
              />
            </div>

            {/* Feature pills */}
            <div className="flex flex-wrap justify-center gap-3 mt-8">
              {[
                { icon: "🎙️", label: "Speaker Diarization" },
                { icon: "📝", label: "Auto Transcription" },
                { icon: "⚡", label: "AI Summaries" },
                { icon: "✅", label: "Action Items" },
              ].map((feat) => (
                <span
                  key={feat.label}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-charcoal bg-white border border-card-border px-3 py-1.5 rounded-full shadow-sm"
                >
                  {feat.icon} {feat.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Processing state */}
        {state === "uploading" && <ProcessingState filename={fileName} />}

        {/* Error state */}
        {state === "error" && (
          <ErrorState message={error} onRetry={handleRetry} />
        )}

        {/* Results */}
        {state === "done" && result && (
          <div className="space-y-6">
            {/* File badge */}
            <div className="animate-fade-in-up flex items-center gap-2 text-sm text-charcoal-light">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M9 18V5l12-2v13" />
                <circle cx="6" cy="18" r="3" />
                <circle cx="18" cy="16" r="3" />
              </svg>
              <span className="font-medium text-charcoal">{result.filename}</span>
              <span className="text-charcoal-light">·</span>
              <span>{result.diarized_transcript.length} segments</span>
              <span className="text-charcoal-light">·</span>
              <span>{result.action_items.length} action items</span>
            </div>

            <SummaryCard summary={result.executive_summary} engine={result.engine} />
            <ActionItemsCard items={result.action_items} />
            <TranscriptCard segments={result.diarized_transcript} />
          </div>
        )}
      </main>

      {/* ---- Footer ---- */}
      <footer className="border-t border-card-border/50 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between text-xs text-charcoal-light">
          <span>© {new Date().getFullYear()} Briefify</span>
          <span className="flex items-center gap-1">
            Powered by
            <span className="font-medium text-charcoal">Whisper</span> ·
            <span className="font-medium text-charcoal">Pyannote</span> ·
            <span className="font-medium text-charcoal">GPT-4o</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
