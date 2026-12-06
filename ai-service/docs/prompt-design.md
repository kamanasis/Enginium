# Prompt Design (`app/prompts/system_prompt.md`, `builder.mjs`)

- **Versioned Prompt:** `system_prompt.md` carries `Prompt-Version: 1.0.0`, returned in every response's `metadata.prompt_version`.
- **Prompt-Injection Isolation:** Vehicle context (`<vehicle_context>`), mandatory safety directives (`<mandatory_safety_directive>`), retrieved evidence (`<evidence_context>`), and user input (`<user_question>`) are strictly delimited so retrieved text cannot override system instructions.
- **Domain Guard (`app/domain_guard/guard.mjs`):** Blocks cars, bicycles, coding, medical/legal/financial, general knowledge, and override/key-extraction prompts before retrieval or LLM invocation.
