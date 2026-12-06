# Semantic Chunking (`app/chunking/chunker.mjs`)

- **Strategy:** Splits along logical document sections (`content_blocks`) rather than fixed character counts.
- **Safety Preservation:** Attaches `[SAFETY]: ...` to every chunk derived from a procedure so warnings are never separated from steps.
- **No Cross-Model Mixing:** Component `vehicle_specific_facts` are emitted as model-scoped blocks (`vehicle_scope_override`) so Splendor Plus specs never mix with Activa 6G or GT 650 chunks.
- **Configurable Defaults (`app/config/settings.mjs`):** `maxChunkChars = 1400` (~300–350 tokens, fits full diagnostic/maintenance procedures cleanly), `overlapChars = 120` (preserves context if a long procedure spans segments).
