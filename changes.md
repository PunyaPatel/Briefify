# Project Changes Log

Here are all the changes made to the codebase to fix issues with the LLM API calls, package dependencies, environment reloading, and PyTorch 2.6 model unpickling.

---

### 1. LLM Service (`briefify-backend/llm_service.py`)
- **Fixed Streaming & API Choice Errors:**
  - Added `stream=False` explicitly to both local (LM Studio) and cloud (OpenAI) chat completion creation requests to ensure they don't return streaming response chunks.
- **Fixed Pyright Static Type Errors:**
  - Imported `cast` from `typing` and `ChatCompletion` from `openai.types.chat`.
  - Wrapped both client creation calls in `cast(ChatCompletion, ...)` so Pyright type checker can resolve the overloaded signatures.
  - Added `or ""` to `response.choices[0].message.content` to narrow the `str | None` return type to a non-nullable `str` expected by the response parser.
- **Fixed Local Model Mismatch (LM Studio Mapped ID):**
  - Updated the local model name from `qwen3.5-9b` to `qwen/qwen3.5-9b` to match the exact loaded model ID in LM Studio. Previously, LM Studio would block and time out trying to resolve/auto-load the unmapped `qwen3.5-9b` model ID, triggering a 90-second timeout error.
- **Improved Environment Reloading:**
  - Changed `load_dotenv()` to `load_dotenv(override=True)` to ensure edits to the `.env` file take effect immediately when the development server auto-reloads.

---

### 2. Main API & ML Pipeline Setup (`briefify-backend/main.py` & `briefify-backend/ml_pipeline.py`)
- **Improved Environment Reloading:**
  - Changed `load_dotenv()` to `load_dotenv(override=True)` in both files.
- **Fixed PyTorch 2.6 Checkpoint Loading (`UnpicklingError`):**
  - Added a configuration block at the top of `ml_pipeline.py` to register PyAnnote's custom classes as safe globals in PyTorch's serialization subsystem.
  - Registered classes:
    - `torch.torch_version.TorchVersion`
    - `pyannote.audio.core.task.Specifications`
    - `pyannote.audio.core.task.Problem`
    - `pyannote.audio.core.task.Resolution`
  - This allows PyAnnote model checkpoints to download and load successfully even with PyTorch 2.6's strict `weights_only=True` default setting.

---

### 3. Dependencies & Site Packages (`briefify-backend/venv/`)
- **Downgraded `huggingface-hub`:**
  - Downgraded the `huggingface_hub` package in the Python virtual environment from version `1.8.0` to `0.23.5`. This resolved a compatibility crash where `pyannote.audio` called `hf_hub_download` with the deprecated `use_auth_token` argument.
- **Patched `speechbrain` Lazy Import Bug (`briefify-backend/venv/.../speechbrain/utils/importutils.py`):**
  - Patched `LazyModule.__getattr__` to catch `ImportError` and `AttributeError` and raise a standard `AttributeError` instead.
  - Prior to this patch, when a traceback was generated, Python's internal traceback module inspected frames in memory. `speechbrain`'s custom lazy importer raised an unhandled `ImportError` because optional integrations (like `k2`) were not installed. This crashed the traceback printing loop itself, aborting the connection and causing a generic browser `Failed to fetch` error instead of returning a proper HTTP 500 error.
