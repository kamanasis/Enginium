# Enginium — Stage 2: Official OEM Knowledge Base Completion, Technical Verification & RAG Integration Report

**Date:** 2026-12-06  
**Active Embedding Provider:** `neural` (`Xenova/bge-small-en-v1.5`, `onnx-q8`, 384 dims, `cls` pooling, L2-normalized, BGE query prefix)  
**Overall Stage 2 Status:** **PARTIALLY COMPLETE** *(5 of 6 vehicles have verified official Owner's Manuals; Honda Activa 6G has verified official HMSI product specifications, while its full Owner's Manual remains VIN-gated on HMSI's portal)*

---

## 1. Initial Knowledge Audit

Before Stage 2:
- **Approved sources (`source_registry.json`):** 6 (`src-hero-splendor-fi-om-2021`, `src-hero-splendor-pro-parts-2017`, `src-enginium-diagnosis-rules`, and 3 `enginium_catalogue` internal references)
- **Pending sources (`pending_sources.json`):** 5 (`Honda Activa 6G`, `Bajaj Pulsar 150`, `Royal Enfield Classic 350`, `Royal Enfield Continental GT 650`, `Royal Enfield Hunter 350`)
- **Rejected/quarantined sources (`rejected_sources.json`):** 5
- **Manufacturer manual documents:** 3 (`hero-splendor-plus-fi-om-2021`, `hero-splendor-pro-parts-2017`, `enginium-safety-triage-rules`)
- **Ingested documents / indexed chunks:** `124` documents / `390` chunks

---

## 2. Vehicle-by-Vehicle Source Coverage

| Vehicle | OEM Manuals / Docs | Verified Sources | Pending Sources | Remaining Technical Gaps |
|---|---|---|---|---|
| **Hero Splendor Plus** | 2 (`hero-splendor-plus-fi-om-2021`, `hero-splendor-pro-parts-2017`) | 2 OEM + catalogue | 0 | Dealer workshop/service manual (non-public) |
| **Honda Activa 6G** | 1 (`honda-activa-110-bs6-official-specs`) | 1 OEM spec sheet/brochure + catalogue | 1 (`src-pending-honda-activa-6g-om`) | Full Owner's Manual (VIN-gated on HMSI portal) for oil grade/capacity, spark plug gap, valve clearance, CVT service intervals |
| **Bajaj Pulsar 150** | 1 (`bajaj-pulsar-150-bs6-sd-om-2026`) | 1 OEM Owner's Manual + catalogue | 0 | Dealer workshop/service manual; Twin Disc variant split/single seat PDFs discovered but not yet individually extracted |
| **Royal Enfield Classic 350** | 1 (`re-classic-350-jseries-bs6-om`) | 1 OEM Owner's Manual + catalogue | 0 | Dealer workshop/service manual; full fastener torque table |
| **Royal Enfield Continental GT 650** | 1 (`re-continental-gt-650-bs6-om-2023`) | 1 OEM Owner's Manual + catalogue | 0 | Dealer workshop/service manual; full fastener torque table |
| **Royal Enfield Hunter 350** | 1 (`re-hunter-350-bs6-om-2026`) | 1 OEM Owner's Manual + catalogue | 0 | Dealer workshop/service manual; full fastener torque table |

---

## 3. Official Documents Discovered, Obtained & Provenance

| Model | Official Document Title | Official Manufacturer URL | SHA-256 | Obtained & Verified |
|---|---|---|---|---|
| **Bajaj Pulsar 150** | Bajaj Pulsar 150 BS VI Single Disc Owner's Manual (`Doc. No. 71120279, REV. 00 JULY 2026`, 56 pp.) | `https://cdn.bajajauto.com/-/media/assets/bajajauto/customer-service/owners-manual/owners-manual-26-20-2026/pulsar-150-sd-single-seat_jr67.pdf` | `2CF3C518F6281A44D5C1036BAF22D8A0C7DD5E50C34AA89D50EEF3A7C8BE89AE` | Yes (`verified`) |
| **Royal Enfield Classic 350** | Royal Enfield Classic 350 (J-Series BS VI Dual Channel) Owner's Manual (138 pp.) | `https://www.royalenfield.com/content/dam/open-pdf/royal-enfield-owners-manual-classic-350-BSVI-english.pdf` | `8A5CF0B7820BB8F877C8621E0973393BA1EC8B5E13401CE68A865EC63D65EEFE` | Yes (`verified`) |
| **Royal Enfield Continental GT 650** | Royal Enfield Continental GT 650 (BS VI) Owner's Manual (2023, 130 pp.) | `https://www.royalenfield.com/content/dam/open-pdf/royal-enfield-continental-gt-650-owners-manual-bs-v1.pdf` | `CF9BD3E7C9DB7173F20121A40EF6D3E511A3FA73C49D327E9CA0409689450A0C` | Yes (`verified`) |
| **Royal Enfield Hunter 350** | Royal Enfield Hunter 350 (J-Series BS VI Dual Channel) Owner's Manual (131 pp.) | `https://www.royalenfield.com/content/dam/open-pdf/royal-enfield-owners-manual-hunter-350_bsvi-english-2026.pdf` | `ADD862C4E4F9C82F98E76807498DA4032FD062F20C0628ED65154F3D6E225FFF` | Yes (`verified`) |
| **Honda Activa 6G / 110** | Official HMSI Activa 110 Product Page & Brochure (`2New-Combine-brochure-for-website.pdf`, 21 pp. image-based) | `https://www.honda2wheelersindia.com/scooter/activa-110` | `4E3627EA5BCB419C1819B5FAB42A748C94CB30A1CC09314DA69E9441559EBA87` | Partial (`verified` product specs; full Owner's Manual VIN-gated) |

**Unavailable / Restricted Sources:**
- **Honda Activa 6G Full Owner's Manual (`src-pending-honda-activa-6g-om`):** HMSI's official Owner's Manual download portal (`honda2wheelersindia.com`) requires the first 8 digits of a customer's VIN/Frame Number. Kept in `pending_sources.json`.
- **OEM Workshop/Service Manuals (all 6 models):** Dealer-restricted; not publicly released without authorized workshop credentials.

---

## 4. Model-Year, Generation Applicability & Key Extracted Facts

- **Bajaj Pulsar 150 (`BS6 FI Single Disc`, 2020–2026):** `149.54 cc` 2-valve 4-stroke single (`58.0 × 56.6 mm`), `9.8:1` CR, `10.30 kW (14 PS) @ 8000 rpm`, `14.1 Nm @ 6500 rpm`, Fuel Injection, **1 spark plug** (`0.8 - 0.9 mm` gap), oil-cooled, 5-speed, `15 L` tank, `80/100-17` / `100/90-17` tubeless (`25 / 28 / 32 psi`), `20 - 30 mm` chain slack, `12 V 4 Ah VRLA`. *Discrepancy noted:* older DTS-i/catalogue entries list twin spark plugs (`0.7 - 0.8 mm`).
- **Royal Enfield Classic 350 (`J-Series 349cc BS VI`, 2021–2026):** `349.34 cc` (`72.0 × 85.8 mm`), `9.5:1` CR, `14.87 kW (20.2 PS) @ 6100 rpm`, `27 Nm @ 4000 rpm`, EFI, `YR7MES / M12 Bosch` or `RER6YCA / M12 Champion` (`0.7 - 0.8 mm`), `SAE 15W 50 API SL JASO MA2` semi-synthetic (`1.7 L` refill / `2.2 L` dry), `DOT 4` (`87 ml` F / `54 ml` R), `100/90-19` / `120/80-18` (`32 psi` F, `32/36 psi` R), E20 up to `13 ± 0.5 L`. *Discrepancy noted:* frontend catalogue lists `1.9 L` oil and `22 psi` front tyre pressure vs OEM `1.7 L` refill and `32 psi`.
- **Royal Enfield Continental GT 650 (`648cc Parallel-Twin BS VI`, 2020–2026):** `647.95 cc` (`78.0 × 67.8 mm`), `9.5:1` CR, `34.9 kW (47.4 PS) @ 7150 rpm`, `52.3 Nm @ 5150 rpm`, `BOSCH UR5CC` (`0.7 - 0.8 mm`), `10W-50 API SL+ JASO MA2` fully synthetic (`3.1 L` routine / `3.9 L` dry), `2W 25 HPCL` fork oil (`473 ml/fork`), `DOT 4` (`50 ml` F / `100 ml` R), `70 Nm` rear axle nut torque, valve clearance inspection/adjustment every `10,000 km`.
- **Royal Enfield Hunter 350 (`J-Series 349cc BS VI`, 2022–2026):** `349 cc` (`72.0 × 85.8 mm`), `9.5:1` CR, `14.87 kW @ 6100 rpm`, `27 Nm @ 4000 rpm`, EFI, `YR7MES / M12 Bosch` or `RER6YCA / M12 Champion` (`0.7 - 0.8 mm`), `SAE 15W 50 API SL JASO MA2` (`1.7 L` refill / `2.2 L` dry), `SS8` fork oil (`452 ± 2.5 cc/leg`), `DOT 4` (`87 ml` F / `54 ml` R), tubeless `110/70-17` (`29 psi`) / `140/70-17` (`32/36 psi`).
- **Honda Activa 6G / 110 (`BS6 eSP / PGM-FI`, 2020–2026):** `109.51 cc`, `9.05 Nm @ 5500 rpm`, `PGM-FI`, `5.3 L` fuel tank, telescopic front suspension, tubeless tyres, side-stand engine cut-off.

---

## 5. Knowledge Validation & RAG Index Rebuild

- **Knowledge Validation (`validate_knowledge.mjs`):** `ok: true`, `errors: []`, `warnings: []` (`11` approved sources, `1` pending source, `5` rejected/quarantined sources, `8` manufacturer manual documents).
- **Index Rebuild (`npm run build-index`):**
  - Before: `124` ingested documents / `390` chunks
  - After: **`129` ingested documents / `395` chunks** (`0` duplicates, `0` rejected)
  - Embedding model: `neural` / `Xenova/bge-small-en-v1.5` (`onnx-q8`, `384` dims, `cls` pooling, normalized, query prefix)
  - Content checksum: `1ae780addafc1121`

---

## 6. Evaluation & Test Results

- `ai-service` unit tests (`npm test`): **36/36 passed** (`0` failed, `0` skipped) after updating the expected ingested document count in `test_ingestion_and_chunking.test.mjs` from `124` to `129`.
- `ai-service` retrieval eval (`npm run evaluate`):
  - `recall_at_5`: **`0.8258`** (up from `0.8030`)
  - `precision_at_5`: **`0.5636`** (up from `0.5455`)
  - `mrr`: **`0.9545`**
  - `ndcg_at_5`: **`0.8399`** (up from `0.8262`)
  - `vehicle_compatibility_accuracy`: **`1.0`**, `behavior_match_rate`: **`1.0`**, `citation_traceability_rate`: **`1.0`**
- `ai-service` LLM eval (`npm run evaluate-llm`, offline fallback): `status_match_rate: 1`, `safety_compliance_rate: 1`, `domain_restriction_success_rate: 1`.
- `ai-service` Agent eval (`npm run evaluate-agent`): `intent_routing_accuracy: 1`, `status_accuracy: 1`, `ui_handoff_success_rate: 1`.
- `node evaluation/run_phase17_eval.mjs`:
  - `knowledge_passed`: `true`, `retrieval_passed`: `14/14` (`recall_at_5: 0.8182`, `precision_at_5: 0.4909`, `mrr: 1`, `compat: 1`, `citations: 1`), `safety_passed`: `19/19`, `domain_passed`: `17/17`, `agent_passed`: `6/6`, `reliability_passed`: `7/7`.
- Model-specific query checks (`test_model_queries.mjs`): All 6 vehicles returned `evidence_found` with `5` compatible results each, retrieving `man-honda-activa-110-bs6-official-specs` (Activa), `man-bajaj-pulsar-150-bs6-sd-om-2026` (Pulsar), and `man-re-classic-350-jseries-bs6-om` (Classic 350) in top 3.

---

## 7. Actions Requiring User Intervention

1. **Honda Activa 6G Full Owner's Manual (`src-pending-honda-activa-6g-om`):**
   - Go to `https://www.honda2wheelersindia.com/` -> **Resources** -> **Owner's Manual**.
   - Enter the first 8 digits of a Honda Activa 6G VIN / Frame Number (found on the RC / invoice / frame).
   - Download the official PDF and inspect the **Specifications** and **Maintenance Schedule** pages (engine oil grade/capacity, spark plug model/gap, CVT belt/roller inspection intervals, tyre pressures).
   - Provide the extracted verified values or save the PDF locally outside the repo and share the verified numbers so we can add `honda-activa-6g-om.json`, move `src-pending-honda-activa-6g-om` to `source_registry.json`, and run `npm run validate-knowledge && npm run build-index`.
   - Note: `pending_sources` remains `1` until Honda's manual is actually obtained and verified, and becomes `0` only after successful verification and ingestion.

---

## 8. Verification, Hardening & Live LLM Readiness Audit Update (2026-12-06)

### Count Definitions (Distinct Metrics)
- **Approved sources (`source_registry.json`):** `11` (`7` `verified`, `4` `enginium_catalogue` / internal taxonomy)
- **Pending sources (`pending_sources.json`):** `1` (`src-pending-honda-activa-6g-om`)
- **Rejected / quarantined sources (`rejected_sources.json`):** `5`
- **Manufacturer manual records (`knowledge/manufacturer_manuals/`):** `8`
- **Ingested approved documents:** `129` (`0` duplicates, `0` rejected)
- **Indexed chunks (`Xenova/bge-small-en-v1.5`, 384 dims, CLS):** `395` (`content_checksum: 1ae780addafc1121`)
- **Baseline evaluation cases (`retrieval_cases.json`):** `14` (`11` scored, `3` abstention/insufficient)
- **OEM regression evaluation cases (`oem_regression_cases.json`):** `18` (`3` per vehicle, `17` scored + `1` Honda 2022 abstention case) + `6` cross-vehicle contamination probes

### Model-Year & Generation Hardening Applied
- Tightened `applicable_model_years` and `vehicle_generation` in both `knowledge/manufacturer_manuals/documents/*.json` and `source_registry.json`:
  - Bajaj Pulsar 150 (`Doc. No. 71120279, REV. 00 JULY 2026`): scoped to `[2026]` (`Next-Gen BS6 FI Single Disc (Single Seat)`).
  - Royal Enfield Classic 350: scoped to `[2023, 2024, 2025, 2026]` (`J-Series 349cc BS VI Dual Channel (E20 Updated; excludes pre-2021 UCE 346cc)`).
  - Royal Enfield Continental GT 650: scoped to `[2023]` (`648cc Parallel-Twin BS VI (2023 E20 Revision)`).
  - Royal Enfield Hunter 350: scoped to `[2026]` (`J-Series 349cc BS VI Dual Channel ABS (2026 Revision)`).
  - Honda Activa 110 / 6G official spec sheet: scoped to `[2025, 2026]` (`BS6 eSP / PGM-FI Activa 110 (Current 2025-2026 Product Spec; does not replace 2020-2024 Activa 6G Owner's Manual)`).

### Retrieval & Compatibility Fixes Applied
- `ai-service/app/metadata/filter.mjs`: added `'continental gt 650 (twin)'` and `'hunter 350 (metro)'` to `MODEL_ALIASES` so `man-re-continental-gt-650-bs6-om-2023` and `man-re-hunter-350-bs6-om-2026` are no longer filtered out by `incompatible_model`.
- `ai-service/app/context/assembler.mjs`: forwarded `verification_status` from `vehicleContext` into `hybridRetrieve` `filters`.

### Final Verified Evaluation Results (Post-Fix)
- `ai-service` unit tests (`npm test`): **37/37 passed** (`0` failed, `0` skipped)
- Baseline retrieval (`npm run evaluate`): `recall_at_5: 0.8258`, `precision_at_5: 0.5636`, `mrr: 0.9545`, `ndcg_at_5: 0.8399`, `vehicle_compatibility_accuracy: 1.0`, `behavior_match_rate: 1.0`, `citation_traceability_rate: 1.0`
- OEM regression (`evaluate_oem_regression.mjs`, 18 cases + 6 contamination probes): `recall_at_5: 0.7157`, `precision_at_5: 0.3176`, `precision_at_r: 0.5980`, `mrr: 0.9706`, `ndcg_at_5: 0.7431`, `vehicle_compatibility_accuracy: 1.0`, `behavior_match_rate: 0.9444` (`17/18`; `OEM-06` correctly excluded the 2025–2026 Activa 110 spec sheet for `model_year: 2022` and returned only generic `verified` `saf-*` safety records), `citation_traceability_rate: 1.0`, `fact_support_rate: 1.0` (`18/18`), `unapproved_source_retrievals: 0`, `cross_vehicle_contamination_failures: 0` (`6/6` probes passed)
- Offline LLM eval (`npm run evaluate-llm`, `OfflineGroundedFallbackProvider` only — NOT live LLM): `status_match_rate: 1.0`, `safety_compliance_rate: 1.0`, `domain_restriction_success_rate: 1.0`
- Agent eval (`npm run evaluate-agent`): `intent_routing_accuracy: 1.0`, `status_accuracy: 1.0`, `ui_handoff_success_rate: 1.0`
- Phase 17 eval (`node evaluation/run_phase17_eval.mjs`): `knowledge_passed: true`, `retrieval_passed: 14/14`, `safety_passed: 19/19`, `domain_passed: 17/17`, `agent_passed: 6/6`, `reliability_passed: 7/7`

### Live LLM Integration Readiness
- **Ready for controlled live LLM integration** (evidence packaging, citations, domain guard, `STOP_RULES`, and `verification_status` / `model_year` filtering are verified).
- **Important guardrail for live LLM prompt/response validation:** Because `OEM-06` can still retrieve generic `verified` `saf-*` safety records when a model-specific manual is missing, the live LLM prompt & post-validator must enforce answer-level abstention whenever retrieved chunks do not contain the requested model-specific specification.

