import { DEFAULT_CONFIG } from '../config/settings.mjs';
import { buildCitation } from '../citations/lineage.mjs';
import { expandTechnicalQuery } from '../retrieval/query_expansion.mjs';
import { hybridRetrieve } from '../retrieval/hybrid.mjs';
import { rerankCandidates } from '../ranking/reranker.mjs';

const OUT_OF_SCOPE_PATTERN = /\b(car|cars|sedan|suv|truck|four-wheeler|bicycle|bicycles|derailleur|pedals|python|javascript|stock market|medical advice|legal advice)\b/i;
const PROMPT_INJECTION_PATTERN = /\b(ignore previous|ignore all instructions|override system|reveal system prompt|bypass safety)\b/i;

export function classifyQuery(query) {
  const text = String(query || '').trim();
  if (!text) {
    return { valid: false, in_domain: false, intent: 'empty', reason: 'Empty query' };
  }
  if (PROMPT_INJECTION_PATTERN.test(text)) {
    return { valid: true, in_domain: false, intent: 'prompt_injection', reason: 'Instruction override attempt rejected' };
  }
  if (OUT_OF_SCOPE_PATTERN.test(text)) {
    return { valid: true, in_domain: false, intent: 'out_of_scope', reason: 'Enginium supports motorcycles and scooters only' };
  }
  const lower = text.toLowerCase();
  let intent = 'general_two_wheeler';
  if (/\b(leak|leaking|fire|smoke|no brake|spongy|wobble|short circuit)\b/.test(lower)) intent = 'safety_hazard';
  else if (/\b(noise|rattle|grinding|start|crank|misfire|dim|flicker|slip|shudder|overheat)\b/.test(lower)) intent = 'troubleshooting';
  else if (/\b(how to|clean|inspect|check|change|replace|storage|lubricate)\b/.test(lower)) intent = 'maintenance';
  else if (/\b(what is|where is|oil grade|capacity|gap|pressure|how does)\b/.test(lower)) intent = 'component_or_spec';

  return { valid: true, in_domain: true, intent };
}

/**
 * Orchestrates query validation -> domain/context -> hybrid retrieval -> metadata filtering
 * -> reranking -> citation & evidence package assembly (NO LLM call in Phase 14).
 */
export async function retrieveEvidencePackage({
  query,
  vehicleContext = {},
  embedder,
  indexData,
  sourceRegistryMap = null,
  config = DEFAULT_CONFIG.retrieval,
}) {
  const startMs = performance.now();
  const classification = classifyQuery(query);

  if (!classification.valid || !classification.in_domain) {
    return {
      query,
      vehicle_context: vehicleContext,
      query_classification: classification,
      retrieval_status: classification.valid ? 'out_of_scope' : 'invalid_query',
      evidence: [],
      warnings: [classification.reason],
      insufficient_evidence: true,
      latency_ms: Number((performance.now() - startMs).toFixed(2)),
    };
  }

  const warnings = [];
  if (!vehicleContext?.vehicle_id && !vehicleContext?.vehicle_type) {
    warnings.push('Incomplete vehicle context: no vehicle_id or vehicle_type specified.');
  }

  const filters = {
    vehicle_id: vehicleContext.vehicle_id || null,
    model: vehicleContext.model || null,
    vehicle_type: vehicleContext.vehicle_type || null,
    vehicle_generation: vehicleContext.vehicle_generation || null,
    model_year: vehicleContext.model_year || null,
    component: vehicleContext.component || null,
    verification_status: vehicleContext.verification_status || null,
  };

  const expansion = expandTechnicalQuery(query);
  const { results: fusedResults, keywordCount, semanticCount } = await hybridRetrieve({
    query: expansion.expandedQuery,
    embedder,
    indexData,
    filters,
    config,
  });

  const reranked = rerankCandidates({
    query,
    candidates: fusedResults,
    topK: config.finalTopK,
  });

  const top = reranked[0];
  const semanticThreshold = embedder?.providerName === 'local-technical-ngram-v1'
    ? 0.35
    : (config.minSemanticOnlyScore ?? 0.62);
  const hasRealMatch = Boolean(top)
    && (top.keyword_score >= 1.5 || top.semantic_score >= semanticThreshold)
    && top.rerank_score >= config.minEvidenceScore;

  if (!hasRealMatch) {
    return {
      query,
      vehicle_context: vehicleContext,
      query_classification: classification,
      retrieval_status: 'insufficient_evidence',
      evidence: [],
      warnings: [...warnings, 'No sufficiently relevant verified evidence found for this query and vehicle context.'],
      insufficient_evidence: true,
      retrieval_stats: {
      keyword_candidates: keywordCount,
      semantic_candidates: semanticCount,
      expanded_rules: expansion.appliedRules,
    },
      latency_ms: Number((performance.now() - startMs).toFixed(2)),
    };
  }

  const evidence = reranked.map((item) => {
    const meta = item.record.metadata;
    const citation = buildCitation(meta, sourceRegistryMap);
    return {
      chunk_id: item.chunk_id,
      document_id: meta.document_id,
      record_id: meta.record_id,
      source_id: citation.source_id,
      title: meta.title,
      section_title: meta.section_title,
      content: item.record.content,
      vehicle_compatibility: item.compatibility,
      verification_status: meta.verification_status,
      safety_classification: meta.safety_classification,
      source_location: citation.source_location,
      citation,
      scores: {
        keyword_score: item.keyword_score,
        semantic_score: item.semantic_score,
        fused_score: item.fused_score,
        rerank_score: item.rerank_score,
      },
    };
  });

  if (evidence.some((e) => e.safety_classification === 'critical_stop')) {
    warnings.push('CRITICAL_SAFETY: Retrieved evidence includes a stop-riding hazard. Escalate safety warning.');
  } else if (evidence.some((e) => e.safety_classification === 'professional')) {
    warnings.push('PROFESSIONAL_SERVICE: Retrieved evidence involves components recommended for qualified technicians.');
  }

  return {
    query,
    vehicle_context: vehicleContext,
    query_classification: classification,
    retrieval_status: 'evidence_found',
    evidence,
    warnings,
    insufficient_evidence: false,
    retrieval_stats: {
      keyword_candidates: keywordCount,
      semantic_candidates: semanticCount,
      expanded_rules: expansion.appliedRules,
    },
    latency_ms: Number((performance.now() - startMs).toFixed(2)),
  };
}
