/**
 * Deterministic Answer-Level Evidence Support & Abstention Gate.
 * Prevents the LLM from answering model-specific technical specification questions
 * when retrieval only matched generic safety/component records, pending OEM sources,
 * or an incompatible model generation/year.
 */

const SPEC_PATTERNS = [
  { key: 'oil_capacity', regex: /\b(oil\s*capacity|how\s*much\s*(engine\s*)?oil|litres?\s*of\s*oil|refill\s*capacity|dry\s*fill)\b/i, evidenceTerms: ['capacity', 'litre', 'liter', 'refill', '1.7', '3.1', '0.9', '1.15', '0.8'] },
  { key: 'oil_grade', regex: /\b(oil\s*grade|which\s*(engine\s*)?oil|viscosity|10w-?30|10w-?50|15w-?50|20w-?50|jaso)\b/i, evidenceTerms: ['10w', '15w', '20w', 'jaso', 'api sl', 'oiltype', 'engine_oil_grade'] },
  { key: 'valve_clearance', regex: /\b(valve\s*clearance|tappet\s*clearance|inlet\s*and\s*exhaust\s*valve)\b/i, evidenceTerms: ['valve clearance', 'tappet'] },
  { key: 'spark_plug_gap', regex: /\b(spark\s*plug\s*gap|electrode\s*gap|plug\s*gap)\b/i, evidenceTerms: ['sparkpluggap', 'spark_plug_gap', 'feeler gauge', '0.6', '0.7', '0.8', '0.9'] },
  { key: 'cvt_service', regex: /\b(cvt\s*(belt|roller|service|interval|replacement)|variator\s*(roller|replacement)\s*interval)\b/i, evidenceTerms: ['interval', 'replace', 'km'] },
  { key: 'torque', regex: /\b(torque\s*(spec|value|setting|nm)|axle\s*nut\s*torque|spindle\s*torque)\b/i, evidenceTerms: ['nm', 'torque'] },
  { key: 'fork_oil', regex: /\b(fork\s*oil|front\s*fork\s*capacity)\b/i, evidenceTerms: ['fork_oil', 'fork oil', 'cc/leg', 'ml / fork', 'ss8'] },
  { key: 'tyre_pressure', regex: /\b(tyre\s*pressure|tire\s*pressure|psi)\b/i, evidenceTerms: ['psi', 'tyre_pressure', 'tirepressure'] },
];

const ACTIVA_PENDING_SPECS = new Set(['oil_capacity', 'oil_grade', 'valve_clearance', 'spark_plug_gap', 'cvt_service', 'torque', 'fork_oil']);

export function evaluateAnswerEvidenceSupport({ question, vehicleContext = {}, evidencePackage }) {
  const q = String(question || '');
  const evidence = Array.isArray(evidencePackage?.evidence) ? evidencePackage.evidence : [];
  const vehicleId = vehicleContext?.vehicle_id ? String(vehicleContext.vehicle_id).toLowerCase() : null;
  const matchedSpecs = SPEC_PATTERNS.filter((p) => p.regex.test(q));

  // 1. Generation mismatch check (e.g., UCE Classic 350 or BS4 Carb Splendor when only J-Series/BS6 exists)
  const asksLegacyUce = /\b(uce|unit\s*construction|older\s*classic\s*350|carburett?ed\s*classic|pre-?2021\s*classic)\b/i.test(q);
  if (asksLegacyUce && vehicleId === 'classic350') {
    return {
      support_status: 'incompatible',
      allowGeneration: false,
      reason: 'Available verified Classic 350 manual covers only the J-Series 349cc BS VI generation, not older UCE/carburetted Classic 350 models.',
      abstentionMessage: 'I could not verify specifications for an older UCE/pre-2021 Classic 350 because the available Royal Enfield manual in Enginium covers only the newer J-Series 349cc BS VI generation. Please consult the applicable UCE-era Owner\'s Manual or an authorised Royal Enfield service centre.',
    };
  }

  const asksBs4Carb = /\b(bs4|carburett?or|carburetted|jetting)\b/i.test(q);
  if (asksBs4Carb && (vehicleId === 'splendor' || vehicleId === 'pulsar')) {
    return {
      support_status: 'incompatible',
      allowGeneration: false,
      reason: 'Available verified OEM manuals cover BS6 FI variants; BS4 carburetted specs are quarantined or unavailable.',
      abstentionMessage: 'I could not verify BS4 carburetted specifications from the available approved documentation, which covers the BS6 Fuel-Injected generation. Please consult the applicable BS4 Owner\'s Manual or an authorised service centre.',
    };
  }

  // 2. Honda Activa 6G pending Owner's Manual guard for unverified OEM numerical specs
  if (vehicleId === 'activa' && matchedSpecs.some((s) => ACTIVA_PENDING_SPECS.has(s.key))) {
    const hasVerifiedActivaManual = evidence.some(
      (e) => e.verification_status === 'verified'
        && e.document_id !== 'honda-activa-110-bs6-official-specs'
        && !String(e.document_id || '').startsWith('saf-')
        && String(e.vehicle_compatibility || '') === 'exact_model',
    );
    if (!hasVerifiedActivaManual) {
      return {
        support_status: 'pending_verification',
        allowGeneration: false,
        reason: 'Full Honda Activa 6G Owner\'s Manual is pending VIN-gated verification (src-pending-honda-activa-6g-om).',
        abstentionMessage: 'I could not verify that specification for your Honda Activa 6G because the full official Honda Owner\'s Manual is still pending verification in Enginium (only basic 109.51cc Activa 110 product specs are verified so far). Please consult your Honda Activa 6G Owner\'s Manual or an authorised Honda service centre.',
      };
    }
  }

  // 3. Generic-safety-only check: if user asks for a specific numerical spec/interval,
  //    generic safety/component docs without actual matching data cannot support an answer.
  const isProceduralCheck = /^\s*(how\s+(do\s+i|to)\s+(inspect|check|clean|lubricate))\b/i.test(q)
    && !/\b(valve\s*clearance|torque|capacity|gap|interval)\b/i.test(q);
  if (matchedSpecs.length > 0 && !isProceduralCheck) {
    const nonSafetyDocs = evidence.filter((e) => !String(e.document_id || '').startsWith('saf-'));
    const combinedLower = nonSafetyDocs.map((e) => String(e.content || '').toLowerCase()).join('\n');
    let hasSpecTerms = matchedSpecs.some((spec) => spec.evidenceTerms.some((term) => combinedLower.includes(term)));

    // Strict numerical/component guard for valve clearance and specific fastener torques
    if (matchedSpecs.some((s) => s.key === 'valve_clearance')) {
      const hasValveNum = /\b(valve|tappet)\s*clearance[^.\n]{0,40}\d+(\.\d+)?\s*mm\b/i.test(combinedLower);
      if (!hasValveNum) hasSpecTerms = false;
    }
    if (matchedSpecs.some((s) => s.key === 'torque')) {
      const specificBolt = q.match(/\b(cylinder\s*head|crankcase|drain\s*plug|caliper|fork)\b/i);
      if (specificBolt && !combinedLower.includes(specificBolt[1].toLowerCase())) {
        hasSpecTerms = false;
      }
    }

    if (nonSafetyDocs.length === 0 || !hasSpecTerms) {
      return {
        support_status: 'unsupported',
        allowGeneration: false,
        reason: 'Retrieved evidence does not contain verified data for the requested technical specification.',
        abstentionMessage: 'I could not verify that specific technical specification from the available approved Enginium documentation. Please consult your official manufacturer Owner\'s Manual or a qualified technician.',
      };
    }
  }

  // 4. Documented cross-source / cross-generation discrepancy check
  const hasConflictNote = evidence.some((e) => /discrepancy|variance|conflicts|generation note/i.test(String(e.content || '')));
  if (hasConflictNote && matchedSpecs.length > 0) {
    return {
      support_status: 'conflicting',
      allowGeneration: true,
      reason: 'Retrieved records note a generation or catalogue-vs-OEM variance; response must disclose both values and their applicability.',
      directive: 'IMPORTANT: Retrieved sources note a generation or catalogue-vs-OEM discrepancy. Present both documented values with their exact source and generation applicability without guessing.',
    };
  }

  return {
    support_status: 'supported',
    allowGeneration: true,
    reason: 'Retrieved approved evidence supports answering within documented scope.',
  };
}
