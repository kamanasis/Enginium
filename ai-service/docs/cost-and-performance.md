# Cost, Token & Performance Controls (`app/config/settings.mjs`)

Configurable limits in `DEFAULT_CONFIG.llm`:
- `maxInputTokens`: `3200` (bounded by retrieval `finalTopK = 5` and `maxChunkChars = 1400`)
- `maxOutputTokens`: `700`
- `maxHistoryTurns`: `4` (`maxHistoryChars = 2000`, cleared automatically on vehicle switch)
- `timeoutMs`: `15000`, `maxRetries`: `1`
- `rateLimitPerMinute`: `30` per client IP

Every response logs `usage` (`prompt_tokens`, `completion_tokens`, `total_tokens`), `latency_ms`, and `model` without storing PII. Exact USD cost depends on the chosen hosted provider's published per-token rates at deployment time (not invented here).
