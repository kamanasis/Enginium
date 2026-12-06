# Enginium Knowledge Coverage Report (Phase 13)

**Generated:** 2026-11-30  
**Scope:** Motorcycles and scooters only (`6` built-in vehicles).

---

## 1. Layer 1 — Vehicle Catalogue Coverage

| Vehicle ID | Name | Type | Exported Parts | Provenance |
|---|---|---|---|---|
| `splendor` | Hero Splendor Plus | Motorcycle | 41 | `enginium_catalogue` (+ Hero Splendor+ FI manual cross-ref on `BIKE_SPEC`) |
| `activa` | Honda Activa 6G | Scooter | 40 | `enginium_catalogue` |
| `pulsar` | Bajaj Pulsar 150 | Motorcycle | 43 | `enginium_catalogue` |
| `classic350` | Royal Enfield Classic 350 | Motorcycle | 40 | `enginium_catalogue` |
| `continental-gt-650` | Royal Enfield Continental GT 650 (Twin) | Motorcycle | 41 | `enginium_catalogue` |
| `hunter-350` | Royal Enfield Hunter 350 (Metro) | Motorcycle | 41 | `enginium_catalogue` |
| **Total** | **6 Vehicles (5 Motorcycles, 1 Scooter)** | — | **246 entries (73 unique IDs)** | — |

---

## 2. Layer 2 — Knowledge Collection Counts

| Collection | Record Count | Verification Status Breakdown |
|---|---|---|
| `manufacturer_manuals` | 3 | `3` `verified` (metadata + section references only; pending OEM manuals quarantined in `pending_sources.json`) |
| `component_knowledge` | 73 | `73` `enginium_catalogue` (with Hero Splendor+ FI OEM-verified dimensional/sprocket/drum notes where backed by `src-hero-splendor-fi-om-2021`) |
| `troubleshooting` | 13 | `13` `enginium_catalogue` (grounded in `diagnosis.js` & `vehicles.js`) |
| `maintenance` | 14 | `14` `enginium_catalogue` |
| `safety` | 15 | `7` `verified` (backed by `STOP_RULES` / `diagnosis.js`), `8` `enginium_catalogue` |

---

## 3. Source Registry Breakdown

- **Approved (`source_registry.json`):** `6` sources (`3` `verified`, `3` `enginium_catalogue`).
- **Pending (`pending_sources.json`):** `5` official OEM manuals awaiting direct retrieval and page-level verification:
  - Honda Activa 6G Owner's Manual (`src-pending-honda-activa-6g-om`)
  - Bajaj Pulsar 150 Owner's/Service Manual (`src-pending-bajaj-pulsar-150-om`)
  - Royal Enfield Classic 350 J-Series Owner's Manual (`src-pending-re-classic-350-om`)
  - Royal Enfield Continental GT 650 Owner's/Service Manual (`src-pending-re-gt650-om`)
  - Royal Enfield Hunter 350 Owner's Manual (`src-pending-re-hunter-350-om`)
- **Quarantined (`rejected_sources.json`):** `5` sources (`3` `rejected`, `1` `conflicting`, `1` `outdated`).

---

## 4. Honest Gaps & Unavailable Authoritative Data
1. **Factory service limits & fastener torques:** Exact valve clearances, drain-plug/axle torque values, and model-year maintenance intervals for Activa 6G, Pulsar 150, Classic 350, Continental GT 650, and Hunter 350 are **not** fabricated; they remain marked `"Unavailable — verify against official manufacturer service manual"` until those 5 pending OEM manuals are retrieved and verified.
2. **Copyright compliance:** Full OEM manual PDFs are not redistributed inside `knowledge/`; only lawful metadata, section references, and factual specifications are stored.
