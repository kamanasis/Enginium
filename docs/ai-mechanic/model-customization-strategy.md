# Phase 18 — Model Customization Strategy & Hardware Assessment

**Selected Strategy:** **Option 1 — Prompt Optimization & RAG/Rule Refinement** (Option 2 LoRA/QLoRA and Option 3 Full Fine-Tuning are **not selected** under the Phase 18 NO-GO decision).

---

## 1. Comparison of Customization Options

| Option | Description | Assessment for Enginium | Status |
|---|---|---|---|
| **Option 1: Prompt Optimization** | Refine `system_prompt.md` (`Prompt-Version: 1.0.0`), delimiter isolation, and `validateStructuredResponse()` | Zero training cost, instant rollback, preserves safety & grounding | **Selected (Active)** |
| **Option 2: PEFT (LoRA / QLoRA)** | Adapt open-weight model (e.g., 3B–7B) on curated two-wheeler Q&A | Unjustified while Phase 17 shows `0` LLM-weight defects and `5` OEM manuals remain pending | **Deferred** |
| **Option 3: Full Fine-Tuning** | Update all model weights | Excessive GPU VRAM/cost and catastrophic-forgetting risk on safety/abstention | **Rejected** |

---

## 2. Development Hardware Assessment (ASUS TUF A15 — RTX 3050)
- **Observed System:** `15.27 GB` system RAM, `12` CPU cores, laptop RTX 3050 (`4 GB` VRAM); Python/CUDA/PyTorch training stack is **not** installed.
- **Feasibility:** `4 GB` VRAM is insufficient for full fine-tuning and severely constrains 7B+ QLoRA training (requiring aggressive offloading/small batch sizes and risking OOM). Hosted training or larger GPUs are **not** authorized without a demonstrated Phase 17 GO justification.
