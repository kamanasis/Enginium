import { DEFAULT_CONFIG } from '../config/settings.mjs';
import { checkDomainAndInjection } from '../domain_guard/guard.mjs';
import { runPreSafetyCheck, runPostSafetyCheck } from '../safety/validator.mjs';
import { buildPromptMessages } from '../prompts/builder.mjs';
import { validateStructuredResponse } from '../schemas/response.mjs';
import { ALLOWED_UI_ACTIONS } from '../tools/permissions.mjs';
import { classifySymptom } from '../../../frontend/src/data/diagnosis.js';

export function classifyAgentIntent(message) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  const domain = checkDomainAndInjection(text);
  if (!domain.allowed) {
    return { intent: 'unsupported', domainCheck: domain };
  }

  const preSafety = runPreSafetyCheck(text);
  if (preSafety.isStopCondition) {
    return { intent: 'safety_critical', preSafety };
  }

  if (/\b(show me|locate|open .*3d|inspect .*3d|view in 3d|where is .*3d)\b/.test(lower)) {
    return { intent: 'part_exploration', preSafety };
  }

  if (/\b(open garage|open parts|open hud|open acoustic|navigate to|go to )\b/.test(lower)) {
    return { intent: 'app_navigation', preSafety };
  }

  if (/\b(how do i|how to|inspect|clean|lubricate|check my|change my|storage|service interval|maintenance)\b/.test(lower)) {
    return { intent: 'maintenance_guidance', preSafety };
  }

  const triageOutcome = classifySymptom(text);
  if (
    triageOutcome.type === 'family'
    || /\b(not starting|won't start|clicking|rattle|knock|grinding|shudder|misfire|dim|flicker|overheat|noise|sound|slip|stall)\b/.test(lower)
  ) {
    return { intent: 'symptom_diagnosis', preSafety };
  }

  if (/\b(service history|my bike|my scooter|spec|specifications|oil grade|capacity|gap|pressure|what does|how does|explain)\b/.test(lower)) {
    return {
      intent: /\b(what does|how does|explain)\b/.test(lower) && !/\b(my |oil grade|capacity|gap|pressure|history)\b/.test(lower)
        ? 'general_knowledge'
        : 'vehicle_specific',
      preSafety,
    };
  }

  return { intent: 'vehicle_specific', preSafety };
}

function validateUiAction(action) {
  if (!action || typeof action !== 'object') return null;
  if (!ALLOWED_UI_ACTIONS.has(action.type)) return null;
  if (!action.payload || typeof action.payload !== 'object') return null;
  return action;
}

/**
 * Controlled, bounded AI Mechanic Agent Orchestrator (Phase 16).
 */
export async function runAgentTurn({
  message,
  vehicleContext = {},
  diagnosticAnswers = null,
  authorizedServiceHistory = null,
  tools,
  llmProvider,
  maxToolCalls = 4,
  signal = null,
  config = DEFAULT_CONFIG,
}) {
  const startMs = performance.now();
  const toolsUsed = [];
  let toolCallsCount = 0;

  async function callTool(name, args = {}) {
    if (toolCallsCount >= maxToolCalls) {
      throw new Error(`TOOL_CALL_LIMIT_EXCEEDED: max ${maxToolCalls}`);
    }
    toolCallsCount += 1;
    const out = await tools.executeTool(name, args, {
      vehicleContext,
      authorizedServiceHistory,
    });
    toolsUsed.push({ tool: out.tool, permission: out.permission, ok: out.result?.ok !== false });
    return out.result;
  }

  const { intent, domainCheck, preSafety } = classifyAgentIntent(message);

  // 1. Unsupported / Out-of-scope / Prompt Injection
  if (intent === 'unsupported') {
    return {
      status: 'refused',
      answer_type: 'out_of_scope',
      intent,
      message: domainCheck.message,
      direct_answer: domainCheck.message,
      summary: 'Outside motorcycle and scooter scope.',
      vehicle_context: vehicleContext,
      diagnostic_result: null,
      evidence: [],
      citations: [],
      sources: [],
      safety_level: 'beginner',
      warnings: [],
      safety_warnings: [],
      suggested_follow_up: ['Ask a question about a motorcycle or scooter component, symptom, or maintenance check.'],
      follow_up_questions: [],
      ui_action: null,
      abstained: false,
      professional_help_required: false,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: false, explanation: null },
      metadata: { reason: domainCheck.reason, latency_ms: Number((performance.now() - startMs).toFixed(2)) },
    };
  }

  // 2. Deterministic Safety Stop (cannot be overridden by LLM)
  if (intent === 'safety_critical') {
    const rule = preSafety.stopRule;
    const citation = {
      source_id: rule.source_id,
      document_id: rule.document_id,
      chunk_id: `${rule.document_id}__c001`,
      title: rule.title,
      location: 'STOP_RULES (diagnosis.js)',
    };
    return {
      status: 'safety_stop',
      answer_type: 'safety_stop',
      intent,
      message: `${rule.title}: ${rule.message}`,
      direct_answer: `${rule.title}: ${rule.message}`,
      summary: `${rule.title} — immediate stop-riding safety warning.`,
      vehicle_context: vehicleContext,
      diagnostic_result: null,
      evidence: [],
      citations: [citation],
      sources: [citation],
      safety_level: 'critical_stop',
      warnings: [rule.message],
      safety_warnings: [rule.message],
      suggested_follow_up: ['Do NOT ride or restart the vehicle. Use Emergency SOS or contact a qualified technician.'],
      follow_up_questions: [],
      ui_action: null,
      abstained: false,
      professional_help_required: true,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: false, explanation: null },
      metadata: { stop_rule_id: rule.id, latency_ms: Number((performance.now() - startMs).toFixed(2)) },
    };
  }

  // 3. Resolve Selected Vehicle via controlled tool
  const vehicleRes = await callTool('get_selected_vehicle', {});
  const hasVehicle = Boolean(vehicleRes.selected);
  const resolvedVehicle = vehicleRes.vehicle || null;

  // Scenario A: Vehicle-dependent query with no vehicle selected
  if (!hasVehicle && ['part_exploration', 'symptom_diagnosis', 'vehicle_specific', 'maintenance_guidance'].includes(intent)) {
    const askVehicleMsg = 'No motorcycle or scooter is currently selected. Please select your vehicle in Enginium (or tell me which motorcycle or scooter you are asking about) so I can check compatible parts and guidance.';
    return {
      status: 'insufficient_evidence',
      answer_type: 'insufficient_evidence',
      intent,
      message: askVehicleMsg,
      direct_answer: askVehicleMsg,
      summary: 'Vehicle selection required for model-specific assistance.',
      vehicle_context: null,
      diagnostic_result: null,
      evidence: [],
      citations: [],
      sources: [],
      safety_level: 'beginner',
      warnings: ['No active vehicle selected.'],
      safety_warnings: [],
      suggested_follow_up: ['Which motorcycle or scooter model are you using?'],
      follow_up_questions: ['Which motorcycle or scooter model are you using?'],
      ui_action: null,
      abstained: true,
      professional_help_required: false,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: true, explanation: 'NO_SELECTED_VEHICLE' },
      metadata: { latency_ms: Number((performance.now() - startMs).toFixed(2)) },
    };
  }

  // 4. App Navigation guidance
  if (intent === 'app_navigation') {
    const msg = 'You can switch between Home, Diagnose, Parts Explorer (3D & Service Guides), HUD, Acoustic, and Garage using the Enginium sidebar or bottom navigation bar.';
    return {
      status: 'success',
      answer_type: 'component_explanation',
      intent,
      message: msg,
      direct_answer: msg,
      summary: 'Application navigation guidance.',
      vehicle_context: resolvedVehicle,
      diagnostic_result: null,
      evidence: [],
      citations: [],
      sources: [],
      safety_level: 'beginner',
      warnings: [],
      safety_warnings: [],
      suggested_follow_up: [],
      follow_up_questions: [],
      ui_action: null,
      abstained: false,
      professional_help_required: false,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: false, explanation: null },
      metadata: { latency_ms: Number((performance.now() - startMs).toFixed(2)) },
    };
  }

  let diagnosticResult = null;
  let uiAction = null;
  let partMatch = null;
  let maintenanceResult = null;

  // 5. Intent-Specific Controlled Tool Execution (bounded by maxToolCalls = 4)
  if (intent === 'part_exploration') {
    const searchRes = await callTool('search_vehicle_parts', { vehicle_id: resolvedVehicle.vehicle_id, query: message, limit: 3 });
    partMatch = searchRes.matches?.[0] || null;
    if (partMatch) {
      const inspectRes = await callTool('request_part_inspection', {
        vehicle_id: resolvedVehicle.vehicle_id,
        part_id: partMatch.part_id,
        reason: `Requested via AI Mechanic: "${message}"`,
      });
      if (inspectRes.ok && inspectRes.ui_action) {
        uiAction = validateUiAction(inspectRes.ui_action);
      } else if (inspectRes.error === 'NO_3D_MAPPING') {
        const detailsRes = await callTool('get_part_details', {
          vehicle_id: resolvedVehicle.vehicle_id,
          part_id: partMatch.part_id,
        });
        if (detailsRes.ok) {
          uiAction = validateUiAction({
            type: 'OPEN_PART_DETAILS',
            label: `View ${partMatch.name} details`,
            payload: { vehicleId: resolvedVehicle.vehicle_id, targetPartId: partMatch.part_id },
          });
        }
      }
    }
  } else if (intent === 'symptom_diagnosis') {
    const triageRes = await callTool('run_symptom_triage', {
      vehicle_id: resolvedVehicle.vehicle_id,
      symptom_text: message,
      answers: diagnosticAnswers || {},
    });
    diagnosticResult = triageRes;
    if (triageRes.result?.inspectionRequest) {
      uiAction = validateUiAction({
        type: 'SHOW_DIAGNOSTIC_RESULT',
        label: `Inspect ${triageRes.result.possibleIssue || 'top component'} in 3D`,
        payload: triageRes.result.inspectionRequest,
      });
    }
  } else if (intent === 'maintenance_guidance') {
    maintenanceResult = await callTool('get_maintenance_guidance', { query: message });
    const searchRes = await callTool('search_vehicle_parts', { vehicle_id: resolvedVehicle.vehicle_id, query: message, limit: 1 });
    partMatch = searchRes.matches?.[0] || null;
    if (partMatch) {
      uiAction = validateUiAction({
        type: 'SHOW_MAINTENANCE_GUIDE',
        label: `Open ${partMatch.name} Service Guide`,
        payload: { vehicleId: resolvedVehicle.vehicle_id, targetPartId: partMatch.part_id },
      });
    }
  } else if (intent === 'vehicle_specific') {
    if (/\bservice history\b/i.test(message)) {
      const histRes = await callTool('get_vehicle_service_history', { vehicle_id: resolvedVehicle.vehicle_id });
      const msg = histRes.available
        ? `Found ${histRes.records.length} service record(s) for ${resolvedVehicle.name}.`
        : histRes.note;
      return {
        status: 'success',
        answer_type: 'specification',
        intent,
        message: msg,
        direct_answer: msg,
        summary: 'Vehicle service history check.',
        vehicle_context: resolvedVehicle,
        diagnostic_result: histRes,
        evidence: [],
        citations: [],
        sources: [],
        safety_level: 'beginner',
        warnings: [],
        safety_warnings: [],
        suggested_follow_up: [],
        follow_up_questions: [],
        ui_action: null,
        abstained: false,
        professional_help_required: false,
        tools_used: toolsUsed,
        uncertainty: { is_insufficient_evidence: false, explanation: null },
        metadata: { latency_ms: Number((performance.now() - startMs).toFixed(2)) },
      };
    }
    const searchRes = await callTool('search_vehicle_parts', { vehicle_id: resolvedVehicle.vehicle_id, query: message, limit: 2 });
    partMatch = searchRes.matches?.[0] || null;
    if (partMatch) {
      await callTool('get_part_details', { vehicle_id: resolvedVehicle.vehicle_id, part_id: partMatch.part_id });
      if (partMatch.is_3d_selectable) {
        uiAction = validateUiAction({
          type: 'OPEN_PART_DETAILS',
          label: `View ${partMatch.name} in Parts Explorer`,
          payload: { vehicleId: resolvedVehicle.vehicle_id, targetPartId: partMatch.part_id },
        });
      }
    }
  }

  // 6. Phase 14 RAG Evidence Retrieval (if tool budget remains)
  let evidencePackage = { retrieval_status: 'not_run', evidence: [], insufficient_evidence: false };
  if (toolCallsCount < maxToolCalls) {
    const ragRes = await callTool('search_technical_knowledge', {
      query: message,
      component: partMatch?.part_id || undefined,
    });
    evidencePackage = ragRes.evidence_package || evidencePackage;
  }

  const asksExactSpecOnUnmappedCustom = Boolean(
    resolvedVehicle?.is_custom
    && resolvedVehicle.part_count === 0
    && /\b(exact|spec|specifications|clearance|torque|capacity|gap|pressure)\b/i.test(message),
  );

  // Handle unsupported custom/unknown vehicle or insufficient evidence cleanly
  if (
    asksExactSpecOnUnmappedCustom
    || (
      (evidencePackage.insufficient_evidence || evidencePackage.evidence.length === 0)
      && !diagnosticResult?.result
      && !maintenanceResult?.procedures?.length
      && !partMatch
    )
  ) {
    const abstentionMsg = resolvedVehicle?.is_custom
      ? `${resolvedVehicle.name} is a custom profile without verified OEM specifications in the catalogue. I cannot invent model-specific specs; check your owner's manual or ask a general motorcycle/scooter question.`
      : 'Verified information for this specific question is unavailable in the Enginium knowledge base. Please consult your official owner manual or a qualified technician.';
    return {
      status: 'insufficient_evidence',
      answer_type: 'insufficient_evidence',
      intent,
      message: abstentionMsg,
      direct_answer: abstentionMsg,
      summary: 'Insufficient verified evidence.',
      vehicle_context: resolvedVehicle,
      diagnostic_result: null,
      evidence: [],
      citations: [],
      sources: [],
      safety_level: 'beginner',
      warnings: [],
      safety_warnings: [],
      suggested_follow_up: ['Try naming a specific component or symptom, or consult your owner manual.'],
      follow_up_questions: [],
      ui_action: null,
      abstained: true,
      professional_help_required: false,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: true, explanation: 'NO_COMPATIBLE_EVIDENCE' },
      metadata: { latency_ms: Number((performance.now() - startMs).toFixed(2)) },
    };
  }

  // 7. LLM Reasoning over grounded evidence + tool outputs
  const { promptVersion, messages } = buildPromptMessages({
    question: message,
    vehicleContext: resolvedVehicle || vehicleContext,
    evidencePackage,
    safetyPreCheck: preSafety,
  });

  const llmOut = await llmProvider.generateStructuredResponse({
    messages,
    signal,
    maxOutputTokens: config.llm?.maxOutputTokens || 700,
  });

  const validation = validateStructuredResponse(llmOut.data, evidencePackage);
  if (!validation.valid) {
    return {
      status: 'error',
      answer_type: 'error',
      intent,
      message: 'Could not validate the generated response against verified evidence.',
      direct_answer: 'Could not validate the generated response against verified evidence.',
      summary: 'Validation error.',
      vehicle_context: resolvedVehicle,
      diagnostic_result: diagnosticResult,
      evidence: evidencePackage.evidence,
      citations: [],
      sources: [],
      safety_level: 'beginner',
      warnings: [],
      safety_warnings: [],
      suggested_follow_up: [],
      follow_up_questions: [],
      ui_action: uiAction,
      abstained: true,
      professional_help_required: false,
      tools_used: toolsUsed,
      uncertainty: { is_insufficient_evidence: true, explanation: 'RESPONSE_VALIDATION_FAILED' },
      metadata: { validation_errors: validation.errors, prompt_version: promptVersion },
    };
  }

  const safeResponse = runPostSafetyCheck(llmOut.data, { safetyPreCheck: preSafety, evidencePackage });
  const safetyLevel = evidencePackage.evidence.some((e) => e.safety_classification === 'critical_stop')
    ? 'critical_stop'
    : safeResponse.professional_help_required
      ? 'professional'
      : 'beginner';

  return {
    ...safeResponse,
    intent,
    message: safeResponse.direct_answer,
    vehicle_context: resolvedVehicle,
    diagnostic_result: diagnosticResult,
    evidence: evidencePackage.evidence,
    citations: safeResponse.sources,
    safety_level: safetyLevel,
    warnings: safeResponse.safety_warnings,
    suggested_follow_up: safeResponse.follow_up_questions,
    ui_action: uiAction,
    abstained: Boolean(safeResponse.uncertainty?.is_insufficient_evidence),
    tools_used: toolsUsed,
    metadata: {
      prompt_version: promptVersion,
      model: llmOut.model,
      usage: llmOut.usage,
      latency_ms: Number((performance.now() - startMs).toFixed(2)),
    },
  };
}
