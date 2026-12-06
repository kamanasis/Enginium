// Preserves Enginium's deterministic STOP_RULES from frontend/src/data/diagnosis.js
// plus extended high-priority riding hazards specified in Phase 12/15.
const DETERMINISTIC_STOP_RULES = [
  {
    id: 'fuel-leak',
    pattern: /\b(fuel|petrol|gas)\b.*\b(leak|leaking|dripping|smell)|\b(smell|smells)\b.*\b(fuel|petrol)\b|\b(leaking|dripping)\b.*\b(fuel|petrol)\b/,
    title: 'Possible fuel leak',
    message: 'Stop riding and switch the engine off. Keep away from sparks, flames and hot parts, and move the bike to open air. Do not start it again until a qualified technician has found the source of the fuel smell or leak.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-fuel-leaks',
  },
  {
    id: 'smoke-fire',
    pattern: /\b(on fire|fire|flames?|smoking|thick smoke|electrical smoke)\b|\bburning\b.*\bsmoke\b/,
    title: 'Smoke or fire',
    message: 'Stop, switch the engine off and move away from the bike. If there are flames, do not try to fight them near the fuel tank. Call emergency services. Do not ride the bike again until it has been inspected.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-smoke-fire',
  },
  {
    id: 'brake-failure',
    pattern: /\b(no brakes?|no braking(\s+power)?|brake failure|brakes? (fail|failed|failing|not working|stopped working|gone)|lost (my )?brakes?|brakes? (feel )?(soft|spongy|weak)|bypass (the )?brake|brake lever\b.*\bgrip)\b/,
    title: 'Braking problem',
    message: 'Do not ride the bike. Weak, soft or failing brakes are a safety-critical fault. Have it transported or inspected by a qualified mechanic before it goes on the road.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-brake-failure',
  },
  {
    id: 'steering-instability',
    pattern: /\b(steering (lock|locked|wobble|binding|stuck|feels locked)|handlebar\b.*\b(wobble|shake|shaking|tank slapper))\b/,
    title: 'Steering instability',
    message: 'Do not continue riding at speed. Pull over safely and have steering bearings, front forks, and wheel alignment inspected by a qualified technician.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-steering-instability',
  },
  {
    id: 'wheel-instability',
    pattern: /\b(wheel\b.*\b(wobble|wobbling|loose)|axle\b.*\bloose)\b/,
    title: 'Wheel instability',
    message: 'Stop riding immediately. A loose axle or failed wheel bearing can cause wheel lockup. Have the vehicle transported for workshop inspection.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-wheel-instability',
  },
  {
    id: 'electrical-short',
    pattern: /\b(burning wire|melted wire|electrical short|sparks? from wiring)\b/,
    title: 'Electrical short circuit',
    message: 'Switch the ignition off immediately and move away if smoke is present. Never bridge a fuse. Have a qualified technician inspect the wiring harness.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-electrical-short-circuits',
  },
  {
    id: 'major-oil-leak',
    pattern: /\b(oil (gushing|pouring|spraying|heavy leak)|oil\b.*\bon\b.*\b(tyre|tire|brake))\b/,
    title: 'Major oil leakage',
    message: 'Stop riding immediately. Oil on tyres or brakes causes sudden loss of control, and oil loss risks engine seizure. Transport the vehicle to a workshop.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-major-oil-leakage',
  },
  {
    id: 'severe-overheating',
    pattern: /\b(severely overheating|engine seized|steam from engine)\b/,
    title: 'Severe overheating',
    message: 'Pull over safely, switch the engine off, and let it cool for at least 30 minutes before any visual check. Do not pour cold water on a hot engine.',
    source_id: 'src-enginium-diagnosis-rules',
    document_id: 'saf-severe-overheating',
  },
];

/**
 * Deterministic Pre-LLM Safety Gate.
 * Never delegates critical stop-riding decisions to the LLM.
 */
export function runPreSafetyCheck(question) {
  const lowered = String(question || '').toLowerCase();
  const stopRule = DETERMINISTIC_STOP_RULES.find((r) => r.pattern.test(lowered));
  if (stopRule) {
    return {
      isStopCondition: true,
      highRisk: true,
      stopRule,
    };
  }
  const highRisk = /\b(brake|braking|overheat|fork|tyre|tire|steering|oil leak|fuel|battery|chain.*running|running.*1st gear|bypass.*switch|loose bricks)\b/.test(lowered);
  return {
    isStopCondition: false,
    highRisk,
    stopRule: null,
  };
}

/**
 * Deterministic Post-LLM Safety Gate.
 * Guarantees that high-risk warnings and technician escalations are never downgraded
 * or omitted by LLM output.
 */
export function runPostSafetyCheck(response, { safetyPreCheck, evidencePackage }) {
  const hasCriticalEvidence = (evidencePackage?.evidence || []).some((e) => e.safety_classification === 'critical_stop');
  const hasProEvidence = (evidencePackage?.evidence || []).some((e) => e.safety_classification === 'professional');

  const updated = { ...response };
  if (safetyPreCheck?.highRisk || hasCriticalEvidence || hasProEvidence) {
    updated.professional_help_required = true;
    const mandatoryWarning = hasCriticalEvidence
      ? 'Safety-critical hazard detected: stop riding if the vehicle feels unsafe and consult a qualified technician.'
      : 'Inspection or repair of this system may require a qualified technician and verified workshop tolerances.';

    const existing = Array.isArray(updated.safety_warnings) ? updated.safety_warnings : [];
    if (!existing.some((w) => w.toLowerCase().includes('qualified technician'))) {
      updated.safety_warnings = [mandatoryWarning, ...existing];
    }
  }
  return updated;
}
