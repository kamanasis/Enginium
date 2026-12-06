# Document Ingestion (`app/ingestion/ingest.mjs`)

1. **Approved-Only Policy:** Reads `knowledge/source_metadata/source_registry.json` and only accepts records with `verification_status` in `{"verified", "enginium_catalogue"}`. Pending, conflicting, outdated, and rejected sources are excluded.
2. **Supported Formats:** Layer 1 vehicle catalogue exports (`vehicle_catalogues/`), verified manual metadata (`manufacturer_manuals/`), component records (`component_knowledge/`), troubleshooting (`troubleshooting/`), maintenance (`maintenance/`), and safety hazards (`safety/`).
3. **Lineage Preservation:** Every ingested document retains `document_id`, `record_id`, `file_path`, `source_ids`, `title`, `vehicle_types`, `manufacturer`, `vehicle_models`, `vehicle_generation`, `system`, `components`, `verification_status`, `safety_classification`, and `page_or_section`.
4. **Integrity:** Detects duplicate `document_id`s, rejects malformed records via `validateIngestedDocument()`, and never modifies Phase 13 `knowledge/` files.
