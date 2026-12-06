// Controlled symptom-to-component query expansion grounded strictly in Enginium's
// approved diagnosis.js families and catalogueSchema.js component taxonomy.
const SYMPTOM_EXPANSION_RULES = [
  {
    id: 'starting_trouble',
    pattern: /\b(too long to start|hard to start|cranks.*not start|won't start|not starting|slowly.*start)\b/i,
    terms: 'starting battery spark-plug starter-motor',
  },
  {
    id: 'poor_pickup_misfire',
    pattern: /\b(loses power|hesitates|misfires|sluggish|poor pickup)\b/i,
    terms: 'pickup misfire spark-plug air-filter ignition-coil',
  },
  {
    id: 'cvt_shudder_grinding',
    pattern: /\b(grinding|shudders|vibrates when moving)\b/i,
    terms: 'cvt v-belt variator-rollers centrifugal-clutch',
  },
  {
    id: 'overheating',
    pattern: /\b(overheating|unusually hot|engine.*hot)\b/i,
    terms: 'overheat cooling-fan engine-oil cooling',
  },
  {
    id: 'braking_concern',
    pattern: /\b(brakes? feel loose|squealing|grinding.*brake)\b/i,
    terms: 'brake-pads front-brake-disc brake-inspection',
  },
  {
    id: 'engine_oil_spec',
    pattern: /\b(oil grade|oil capacity)\b/i,
    terms: 'engine-oil maintenance oil check',
  },
];

/**
 * Expands everyday symptom phrasing with approved Enginium terminology without
 * mutating the original query or adding unsupported specifications.
 */
export function expandTechnicalQuery(query) {
  const original = String(query || '').trim();
  if (!original) {
    return { originalQuery: original, expandedQuery: original, appliedRules: [] };
  }

  const additions = [];
  const appliedRules = [];
  for (const rule of SYMPTOM_EXPANSION_RULES) {
    if (rule.pattern.test(original)) {
      additions.push(rule.terms);
      appliedRules.push(rule.id);
    }
  }

  return {
    originalQuery: original,
    expandedQuery: additions.length > 0 ? `${original} ${additions.join(' ')}` : original,
    appliedRules,
  };
}
