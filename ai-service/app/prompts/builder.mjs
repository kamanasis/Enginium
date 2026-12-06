import fs from 'node:fs';
import path from 'node:path';
import { AI_SERVICE_ROOT } from '../config/settings.mjs';

const SYSTEM_PROMPT_PATH = path.join(AI_SERVICE_ROOT, 'app', 'prompts', 'system_prompt.md');

export function loadSystemPrompt() {
  const raw = fs.readFileSync(SYSTEM_PROMPT_PATH, 'utf8');
  const versionMatch = raw.match(/Prompt-Version:\s*([^\r\n]+)/i);
  return {
    version: versionMatch ? versionMatch[1].trim() : '1.0.0',
    text: raw.trim(),
  };
}

/**
 * Builds an isolated prompt payload wrapping retrieved evidence in data delimiters
 * so untrusted text inside documents or user input cannot override system rules.
 */
export function buildPromptMessages({
  question,
  vehicleContext = {},
  evidencePackage,
  conversationHistory = [],
  safetyPreCheck = null,
  supportGate = null,
}) {
  const { version, text: systemPrompt } = loadSystemPrompt();

  const vehicleBlock = JSON.stringify({
    vehicle_id: vehicleContext.vehicle_id || null,
    vehicle_type: vehicleContext.vehicle_type || null,
    manufacturer: vehicleContext.manufacturer || null,
    model: vehicleContext.model || null,
    vehicle_generation: vehicleContext.vehicle_generation || null,
    model_year: vehicleContext.model_year || null,
    selected_component: vehicleContext.component || null,
  });

  const evidenceItems = (evidencePackage?.evidence || []).map((e) => ({
    chunk_id: e.chunk_id,
    document_id: e.document_id,
    source_id: e.source_id,
    title: e.title,
    location: e.source_location,
    vehicle_compatibility: e.vehicle_compatibility,
    verification_status: e.verification_status,
    safety_classification: e.safety_classification,
    content: e.content,
  }));

  const userPayload = [
    '<vehicle_context>',
    vehicleBlock,
    '</vehicle_context>',
    safetyPreCheck?.highRisk
      ? `<mandatory_safety_directive>${JSON.stringify(safetyPreCheck)}</mandatory_safety_directive>`
      : '',
    supportGate?.directive
      ? `<support_directive>${supportGate.directive}</support_directive>`
      : '',
    '<evidence_context>',
    JSON.stringify(evidenceItems),
    '</evidence_context>',
    '<user_question>',
    String(question || '').trim(),
    '</user_question>',
  ]
    .filter(Boolean)
    .join('\n');

  const messages = [{ role: 'system', content: systemPrompt }];
  for (const turn of conversationHistory) {
    messages.push({ role: turn.role, content: String(turn.content || '') });
  }
  messages.push({ role: 'user', content: userPayload });

  return { promptVersion: version, messages };
}
