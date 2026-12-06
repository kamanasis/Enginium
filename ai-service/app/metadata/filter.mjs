import { APPROVED_STATUSES } from '../schemas/evidence.mjs';

const MODEL_ALIASES = {
  splendor: ['splendor', 'hero splendor plus', 'splendor plus'],
  activa: ['activa', 'honda activa 6g', 'activa 6g'],
  pulsar: ['pulsar', 'bajaj pulsar 150', 'pulsar 150'],
  classic350: ['classic350', 'royal enfield classic 350', 'classic 350'],
  'continental-gt-650': ['continental-gt-650', 'royal enfield continental gt 650 (twin)', 'continental gt 650 (twin)', 'continental gt 650', 'gt 650'],
  'hunter-350': ['hunter-350', 'royal enfield hunter 350 (metro)', 'hunter 350 (metro)', 'hunter 350'],
};

function matchesModel(recordModels, requestedVehicleId, requestedModelName) {
  if (!Array.isArray(recordModels) || recordModels.length === 0) return true;
  const lowered = recordModels.map((m) => String(m).toLowerCase());
  const targets = new Set();
  if (requestedVehicleId) targets.add(String(requestedVehicleId).toLowerCase());
  if (requestedModelName) targets.add(String(requestedModelName).toLowerCase());
  for (const [id, aliases] of Object.entries(MODEL_ALIASES)) {
    if (targets.has(id) || aliases.some((a) => targets.has(a))) {
      targets.add(id);
      aliases.forEach((a) => targets.add(a));
    }
  }
  return lowered.some((m) => targets.has(m));
}

/**
 * Applies hard metadata & vehicle compatibility filtering BEFORE final result assembly.
 * Returns { allowed, compatibility } so incompatible models/generations are excluded.
 */
export function evaluateRecordCompatibility(metadata, filters = {}) {
  if (!metadata || !APPROVED_STATUSES.has(metadata.verification_status)) {
    return { allowed: false, reason: 'unverified_status' };
  }

  // Filter out unsupported vehicle categories if query/context specifies one
  const reqType = filters.vehicle_type ? String(filters.vehicle_type).toLowerCase() : null;
  if (reqType && reqType !== 'both') {
    const recTypes = Array.isArray(metadata.vehicle_types) ? metadata.vehicle_types : [];
    const typeCompatible = recTypes.includes('both') || recTypes.includes(reqType);
    if (!typeCompatible) {
      return { allowed: false, reason: 'incompatible_vehicle_type' };
    }
  }

  // Optional explicit filters
  if (filters.verification_status && metadata.verification_status !== filters.verification_status) {
    return { allowed: false, reason: 'verification_filter_mismatch' };
  }
  if (filters.safety_classification && metadata.safety_classification !== filters.safety_classification) {
    return { allowed: false, reason: 'safety_filter_mismatch' };
  }
  if (filters.system && !String(metadata.system || '').toLowerCase().includes(String(filters.system).toLowerCase())) {
    return { allowed: false, reason: 'system_filter_mismatch' };
  }
  if (filters.component) {
    const comps = Array.isArray(metadata.components) ? metadata.components : [];
    if (!comps.includes(filters.component)) {
      return { allowed: false, reason: 'component_filter_mismatch' };
    }
  }
  if (filters.vehicle_generation) {
    const gen = String(metadata.vehicle_generation || '');
    if (!gen || gen === 'All' || gen === 'Model-Mapped' || !gen.toLowerCase().includes(String(filters.vehicle_generation).toLowerCase())) {
      return { allowed: false, reason: 'generation_mismatch' };
    }
  }
  if (filters.model_year && Array.isArray(metadata.applicable_model_years) && metadata.applicable_model_years.length > 0) {
    if (!metadata.applicable_model_years.includes(Number(filters.model_year))) {
      return { allowed: false, reason: 'model_year_mismatch' };
    }
  }

  // Model-level compatibility guard: never return another specific model's specs
  const hasModelContext = Boolean(filters.vehicle_id || filters.model);
  const recModels = metadata.vehicle_models || [];
  if (hasModelContext && recModels.length > 0) {
    const exactMatch = matchesModel(recModels, filters.vehicle_id, filters.model);
    if (!exactMatch) {
      return { allowed: false, reason: 'incompatible_model' };
    }
    return { allowed: true, compatibility: 'exact_model' };
  }

  return {
    allowed: true,
    compatibility: reqType ? 'compatible_type' : 'general_two_wheeler',
  };
}

export function filterRecordsByMetadata(records, filters = {}) {
  const passed = [];
  for (const rec of records) {
    const check = evaluateRecordCompatibility(rec.metadata, filters);
    if (check.allowed) {
      passed.push({ record: rec, compatibility: check.compatibility });
    }
  }
  return passed;
}
