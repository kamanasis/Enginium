# LLM Provider Selection & Hosted vs. Local Evaluation

## 1. Environment Findings
- **Observed System:** `15.27 GB` system RAM, `12` CPU cores, ASUS TUF A15 (laptop RTX 3050 = `4 GB` VRAM).
- **Local LLM Daemon:** `ollama` is **not** installed in this environment.
- **Provider API Keys:** No hosted API keys (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) are configured in the environment.

## 2. Hosted vs. Local Open-Weight Comparison

| Dimension | Hosted LLM via Provider API (e.g. OpenAI / Gemini API) | Local Open-Weight via Ollama (`127.0.0.1:11434/v1`) |
|---|---|---|
| **Hardware Fit (RTX 3050 4 GB VRAM, 15.27 GB RAM)** | Zero local GPU/RAM pressure | 4 GB VRAM restricts local models to small 1.5B–3B 4-bit quantized models (`q4_K_M`) or slow CPU/RAM offloading on 7B–8B models |
| **JSON Schema & Grounding Reliability** | High reliability on structured JSON output | Small 1.5B–3B models frequently drop JSON schema keys or hallucinate citations under RAG |
| **Privacy & Data Transfer** | Queries + retrieved passages sent to provider API (secrets stay server-side) | 100% local data residency |
| **Network & Rate Limits** | Requires internet + provider quota; handled via `OpenAICompatibleProvider` | Works offline once model weights are pulled |

## 3. Selected Architecture & Replacement
- **Recommended Production Target:** Hosted OpenAI-compatible or Gemini API (`ENGINIUM_LLM_PROVIDER=openai-compatible`) for reliable structured JSON adherence, with local Ollama (`ENGINIUM_LLM_BASE_URL=http://127.0.0.1:11434/v1`) supported via the exact same `OpenAICompatibleProvider` adapter.
- **Current Offline Verification Mode:** `OfflineGroundedFallbackProvider` (`deterministic-evidence-synthesizer-v1`) runs in automated tests and CI without network or API keys. Live hosted/Ollama inference remains **pending API key / Ollama setup**.
- **Replacing the Provider:** Set `ENGINIUM_LLM_PROVIDER`, `ENGINIUM_LLM_MODEL`, `ENGINIUM_LLM_BASE_URL`, and `ENGINIUM_LLM_API_KEY` on the backend only — zero code changes required in `pipeline.mjs` or `frontend/`.
