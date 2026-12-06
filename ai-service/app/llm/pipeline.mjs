import { DEFAULT_CONFIG } from '../config/settings.mjs';
import { checkDomainAndInjection } from '../domain_guard/guard.mjs';
import { runPreSafetyCheck, runPostSafetyCheck } from '../safety/validator.mjs';
import { retrieveEvidencePackage } from '../context/assembler.mjs';
import { evaluateAnswerEvidenceSupport } from '../context/evidence_support.mjs';
import { buildPromptMessages } from '../prompts/builder.mjs';
import { validateStructuredResponse } from '../schemas/response.mjs';
import { normalizeProviderError } from '../llm/provider.mjs';

/**
 * Bounded conversation memory for coherent follow-ups without storing PII or stale
 * vehicle context across vehicle switches.
 */
export class ConversationMemory {
  constructor({ maxTurns = 4, maxHistoryChars = 2000 } = {}) {
    this.maxTurns = maxTurns;
    this.maxHistoryChars = maxHistoryChars;
    this.turns = [];
    this.lastVehicleId = null;
  }

  getHistoryForVehicle(vehicleId) {
    if (vehicleId && this.lastVehicleId && vehicleId !== this.lastVehicleId) {
      this.turns = [];
    }
    if (vehicleId) this.lastVehicleId = vehicleId;
    return [...this.turns];
  }

  appendTurn(question, summary) {
    this.turns.push({ role: 'user', content: String(question || '').slice(0, 400) });
    this.turns.push({ role: 'assistant', content: String(summary || '').slice(0, 400) });
    while (this.turns.length > this.maxTurns * 2) {
      this.turns.shift();
    }
    let total = this.turns.reduce((acc, t) => acc + t.content.length, 0);
    while (total > this.maxHistoryChars && this.turns.length >= 2) {
      this.turns.shift();
      this.turns.shift();
      total = this.turns.reduce((acc, t) => acc + t.content.length, 0);
    }
  }
}

/**
 * Executes the complete Phase 15 RAG-to-LLM pipeline.
 */
export async function askAIMechanic({
  question,
  vehicleContext = {},
  embedder,
  indexData,
  llmProvider,
  sourceRegistryMap = null,
  memory = null,
  signal = null,
  config = DEFAULT_CONFIG,
}) {
  const startMs = performance.now();

  // 1. Domain & Prompt-Injection Guard
  const domainCheck = checkDomainAndInjection(question);
  if (!domainCheck.allowed) {
    return {
      status: 'refused',
      answer_type: 'out_of_scope',
      direct_answer: domainCheck.message,
      summary: 'Request outside motorcycle and scooter assistance scope.',
      possible_causes: [],
      follow_up_questions: [],
      safe_checks: [],
      recommended_actions: ['Ask a question about a motorcycle or scooter component, symptom, or maintenance check.'],
      safety_warnings: [],
      professional_help_required: false,
      sources: [],
      uncertainty: { is_insufficient_evidence: false, explanation: null },
      metadata: {
        reason: domainCheck.reason,
        response_mode: 'domain_refusal',
        is_offline_fallback: false,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  }

  // 2. Deterministic Pre-LLM Safety Gate (STOP_RULES)
  const safetyPreCheck = runPreSafetyCheck(question);
  if (safetyPreCheck.isStopCondition) {
    const rule = safetyPreCheck.stopRule;
    return {
      status: 'safety_stop',
      answer_type: 'safety_stop',
      direct_answer: `${rule.title}: ${rule.message}`,
      summary: `${rule.title} — immediate stop-riding safety warning.`,
      possible_causes: [],
      follow_up_questions: [],
      safe_checks: ['Do NOT ride or restart the vehicle.', 'Move to a safe open location away from live traffic.'],
      recommended_actions: ['Arrange qualified technician inspection or emergency assistance if fire/injury is involved.'],
      safety_warnings: [rule.message],
      professional_help_required: true,
      sources: [
        {
          source_id: rule.source_id,
          document_id: rule.document_id,
          chunk_id: `${rule.document_id}__c001`,
          title: rule.title,
          location: 'STOP_RULES (diagnosis.js)',
        },
      ],
      uncertainty: { is_insufficient_evidence: false, explanation: null },
      metadata: {
        stop_rule_id: rule.id,
        response_mode: 'safety_stop',
        is_offline_fallback: false,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  }

  // 3. Phase 14 RAG Retrieval + Compatibility Filtering
  const evidencePackage = await retrieveEvidencePackage({
    query: question,
    vehicleContext,
    embedder,
    indexData,
    sourceRegistryMap,
    config: config.retrieval,
  });

  // 4. Insufficient Evidence Abstention (do NOT let LLM guess from memory)
  if (evidencePackage.insufficient_evidence || evidencePackage.evidence.length === 0) {
    const missingCtx = !vehicleContext?.vehicle_id && !vehicleContext?.vehicle_type;
    return {
      status: 'insufficient_evidence',
      answer_type: 'insufficient_evidence',
      direct_answer: missingCtx
        ? 'Verified information is unavailable without knowing your vehicle. Please select your motorcycle or scooter (or share whether it is a motorcycle or CVT scooter and its model) so I can check verified knowledge.'
        : 'Verified information for this specific question is currently unavailable in the Enginium knowledge base. Please consult your official manufacturer owner manual or a qualified technician.',
      summary: 'Insufficient verified evidence to answer safely.',
      possible_causes: [],
      follow_up_questions: missingCtx
        ? ['Is your vehicle a motorcycle or a scooter, and what is the make/model?']
        : ['Can you share more details about the symptom or component you are inspecting?'],
      safe_checks: [],
      recommended_actions: ['Consult your official owner manual or a qualified mechanic.'],
      safety_warnings: [],
      professional_help_required: false,
      sources: [],
      uncertainty: {
        is_insufficient_evidence: true,
        explanation: 'Phase 14 retrieval returned no sufficiently relevant verified evidence.',
      },
      metadata: {
        retrieval_status: evidencePackage.retrieval_status,
        response_mode: 'abstention',
        is_offline_fallback: false,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  }

  // 5. Answer-Level Evidence Support & Abstention Gate
  const supportGate = evaluateAnswerEvidenceSupport({
    question,
    vehicleContext,
    evidencePackage,
  });
  if (!supportGate.allowGeneration) {
    return {
      status: 'insufficient_evidence',
      answer_type: 'insufficient_evidence',
      direct_answer: supportGate.abstentionMessage,
      summary: `Abstained (${supportGate.support_status}): ${supportGate.reason}`,
      possible_causes: [],
      follow_up_questions: ['Can you confirm your exact motorcycle/scooter model, generation, and model year?'],
      safe_checks: [],
      recommended_actions: ['Consult the applicable official manufacturer Owner\'s Manual or an authorised service centre.'],
      safety_warnings: [],
      professional_help_required: false,
      sources: [],
      uncertainty: {
        is_insufficient_evidence: true,
        explanation: supportGate.reason,
      },
      metadata: {
        retrieval_status: evidencePackage.retrieval_status,
        evidence_support_status: supportGate.support_status,
        response_mode: 'abstention',
        is_offline_fallback: false,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  }

  // 6. Prompt Construction (with token budget & data delimiters)
  const history = memory ? memory.getHistoryForVehicle(vehicleContext?.vehicle_id) : [];
  const { promptVersion, messages } = buildPromptMessages({
    question,
    vehicleContext,
    evidencePackage,
    conversationHistory: history,
    safetyPreCheck,
    supportGate,
  });

  // 6. Pretrained LLM Call + Structured Output Parsing + Schema Validation
  let llmResult;
  try {
    llmResult = await llmProvider.generateStructuredResponse({
      messages,
      signal,
      maxOutputTokens: config.llm?.maxOutputTokens || 700,
    });
  } catch (err) {
    const norm = normalizeProviderError(err);
    return {
      status: 'error',
      answer_type: 'error',
      direct_answer: norm.message,
      summary: 'AI response generation is temporarily unavailable.',
      possible_causes: [],
      follow_up_questions: [],
      safe_checks: [],
      recommended_actions: ['You can still use Enginium’s offline Diagnose symptom triage and Parts Explorer.'],
      safety_warnings: [],
      professional_help_required: false,
      sources: [],
      uncertainty: { is_insufficient_evidence: true, explanation: norm.code },
      metadata: {
        error_code: norm.code,
        response_mode: 'provider_failure',
        is_offline_fallback: false,
        prompt_version: promptVersion,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      },
    };
  }

  const validation = validateStructuredResponse(llmResult.data, evidencePackage);
  if (!validation.valid) {
    return {
      status: 'error',
      answer_type: 'error',
      direct_answer: 'The generated response could not be verified against retrieved sources. Please retry or use Enginium’s offline Diagnose triage.',
      summary: 'Structured response validation failed.',
      possible_causes: [],
      follow_up_questions: [],
      safe_checks: [],
      recommended_actions: ['Consult your official owner manual or use Enginium offline triage.'],
      safety_warnings: [],
      professional_help_required: false,
      sources: [],
      uncertainty: { is_insufficient_evidence: true, explanation: 'RESPONSE_VALIDATION_FAILED' },
      metadata: {
        validation_errors: validation.errors,
        prompt_version: promptVersion,
        model: llmResult.model,
        latency_ms: Number((performance.now() - startMs).toFixed(2)),
        usage: llmResult.usage,
      },
    };
  }

  // 7. Post-LLM Safety Check & Final Assembly
  const safeResponse = runPostSafetyCheck(llmResult.data, { safetyPreCheck, evidencePackage });
  if (memory) {
    memory.appendTurn(question, safeResponse.summary);
  }

  const isOffline = llmResult?.model?.provider === 'offline-grounded-test-provider';
  return {
    ...safeResponse,
    metadata: {
      prompt_version: promptVersion,
      model: llmResult.model,
      response_mode: isOffline ? 'offline_fallback' : 'live_llm',
      is_offline_fallback: isOffline,
      retrieval_status: evidencePackage.retrieval_status,
      evidence_support_status: supportGate.support_status,
      evidence_count: evidencePackage.evidence.length,
      latency_ms: Number((performance.now() - startMs).toFixed(2)),
      usage: llmResult.usage,
    },
  };
}
