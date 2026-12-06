import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledgeRoot = path.resolve(__dirname, '..');

const VALID_VEHICLE_TYPES = new Set(['motorcycle', 'scooter', 'both']);
const VALID_APPROVED_STATUSES = new Set(['verified', 'enginium_catalogue']);
const VALID_SAFETY_TIERS = new Set(['beginner', 'intermediate', 'professional', 'critical_stop']);

const errors = [];
const warnings = [];

function readJson(relPath) {
  const fullPath = path.join(knowledgeRoot, relPath);
  if (!fs.existsSync(fullPath)) {
    errors.push(`Missing file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

function assertNonEmptyString(val, ctx) {
  if (typeof val !== 'string' || val.trim().length === 0) {
    errors.push(`Missing or empty string for ${ctx}`);
  }
}

function assertArray(val, ctx, minLen = 0) {
  if (!Array.isArray(val) || val.length < minLen) {
    errors.push(`Expected array (min ${minLen}) for ${ctx}`);
  }
}

// 1. Source Metadata Registries
const sourceRegistry = readJson('source_metadata/source_registry.json');
const pendingSources = readJson('source_metadata/pending_sources.json');
const rejectedSources = readJson('source_metadata/rejected_sources.json');

const approvedSourceMap = new Map();
if (sourceRegistry?.sources) {
  for (const src of sourceRegistry.sources) {
    assertNonEmptyString(src.source_id, 'source_registry.source_id');
    if (approvedSourceMap.has(src.source_id)) {
      errors.push(`Duplicate source_id in source_registry.json: ${src.source_id}`);
    }
    if (!VALID_APPROVED_STATUSES.has(src.verification_status)) {
      errors.push(`Invalid approved verification_status "${src.verification_status}" in source_registry.json for ${src.source_id}`);
    }
    approvedSourceMap.set(src.source_id, src);
  }
}

// 2. Vehicle Catalogues
const catIndex = readJson('vehicle_catalogues/index.json');
const validVehicleIds = new Set();
const validPartIds = new Set();
let exportedPartEntries = 0;

if (catIndex?.vehicles) {
  for (const entry of catIndex.vehicles) {
    assertNonEmptyString(entry.vehicle_id, 'vehicle_catalogues index vehicle_id');
    if (validVehicleIds.has(entry.vehicle_id)) {
      errors.push(`Duplicate vehicle_id in vehicle_catalogues/index.json: ${entry.vehicle_id}`);
    }
    validVehicleIds.add(entry.vehicle_id);
    if (!VALID_VEHICLE_TYPES.has(entry.vehicle_type)) {
      errors.push(`Unsupported vehicle_type "${entry.vehicle_type}" in vehicle_catalogues for ${entry.vehicle_id}`);
    }

    const catDoc = readJson(`vehicle_catalogues/${entry.file}`);
    if (catDoc) {
      if (catDoc.vehicle?.id !== entry.vehicle_id) {
        errors.push(`Vehicle ID mismatch in vehicle_catalogues/${entry.file}`);
      }
      const seenPartsInVehicle = new Set();
      for (const p of catDoc.parts || []) {
        exportedPartEntries += 1;
        if (seenPartsInVehicle.has(p.id)) {
          errors.push(`Duplicate part id "${p.id}" inside vehicle_catalogues/${entry.file}`);
        }
        seenPartsInVehicle.add(p.id);
        validPartIds.add(p.id);
      }
    }
  }
}

// 3. Manufacturer Manuals (must be strictly verified)
const manIndex = readJson('manufacturer_manuals/index.json');
const manDocIds = new Set();
if (manIndex?.documents) {
  for (const entry of manIndex.documents) {
    if (entry.verification_status !== 'verified') {
      errors.push(`Non-verified document "${entry.document_id}" found in manufacturer_manuals/index.json`);
    }
    const doc = readJson(`manufacturer_manuals/${entry.file}`);
    if (doc) {
      if (manDocIds.has(doc.document_id)) {
        errors.push(`Duplicate document_id: ${doc.document_id}`);
      }
      manDocIds.add(doc.document_id);
      if (doc.verification_status !== 'verified') {
        errors.push(`Non-verified status in manufacturer_manuals/${entry.file}`);
      }
      if (!VALID_VEHICLE_TYPES.has(doc.vehicle_type)) {
        errors.push(`Invalid vehicle_type "${doc.vehicle_type}" in ${entry.file}`);
      }
      if (!VALID_SAFETY_TIERS.has(doc.safety_classification)) {
        errors.push(`Invalid safety_classification "${doc.safety_classification}" in ${entry.file}`);
      }
      const src = approvedSourceMap.get(doc.source_reference);
      if (!src || src.verification_status !== 'verified') {
        errors.push(`Document ${doc.document_id} references missing or non-verified source "${doc.source_reference}"`);
      }
    }
  }
}

// 4. Component Knowledge
const compIndex = readJson('component_knowledge/index.json');
const compIds = new Set();
if (compIndex?.records) {
  for (const entry of compIndex.records) {
    const rec = readJson(`component_knowledge/${entry.file}`);
    if (!rec) continue;
    if (compIds.has(rec.component_id)) {
      errors.push(`Duplicate component_id: ${rec.component_id}`);
    }
    compIds.add(rec.component_id);
    if (!validPartIds.has(rec.component_id)) {
      errors.push(`Component knowledge "${rec.component_id}" not found in exported vehicle catalogues`);
    }
    if (!VALID_APPROVED_STATUSES.has(rec.verification_status)) {
      errors.push(`Invalid verification_status "${rec.verification_status}" in component ${rec.component_id}`);
    }
    if (!VALID_SAFETY_TIERS.has(rec.safety_classification)) {
      errors.push(`Invalid safety_classification "${rec.safety_classification}" in component ${rec.component_id}`);
    }
    assertArray(rec.vehicle_types, `component ${rec.component_id}.vehicle_types`, 1);
    for (const vt of rec.vehicle_types || []) {
      if (!VALID_VEHICLE_TYPES.has(vt) || vt === 'both') {
        errors.push(`Invalid vehicle_type "${vt}" in component ${rec.component_id}`);
      }
    }
    assertArray(rec.source_references, `component ${rec.component_id}.source_references`, 1);
    for (const sRef of rec.source_references || []) {
      if (!approvedSourceMap.has(sRef)) {
        errors.push(`Component ${rec.component_id} references unknown source "${sRef}"`);
      }
    }
    for (const relId of rec.related_components || []) {
      if (!validPartIds.has(relId)) {
        errors.push(`Component ${rec.component_id} references unknown related component "${relId}"`);
      }
    }
  }
}

// 5. Troubleshooting, Maintenance & Safety Collections
function validateRecordCollection(collection, idField, vehicleField, requiredFields) {
  const idx = readJson(`${collection}/index.json`);
  const seenIds = new Set();
  if (!idx?.records) return 0;

  for (const entry of idx.records) {
    const rec = readJson(`${collection}/${entry.file}`);
    if (!rec) continue;
    const id = rec[idField];
    assertNonEmptyString(id, `${collection}.${idField}`);
    if (seenIds.has(id)) {
      errors.push(`Duplicate ${idField} in ${collection}: ${id}`);
    }
    seenIds.add(id);

    for (const field of requiredFields) {
      if (rec[field] === undefined || rec[field] === null) {
        errors.push(`Missing required field "${field}" in ${collection}/${entry.file}`);
      }
    }

    if (!VALID_APPROVED_STATUSES.has(rec.verification_status)) {
      errors.push(`Disallowed status "${rec.verification_status}" in approved ${collection}/${entry.file}`);
    }
    if (!VALID_SAFETY_TIERS.has(rec.safety_classification)) {
      errors.push(`Invalid safety_classification "${rec.safety_classification}" in ${collection}/${entry.file}`);
    }
    assertArray(rec.applicable_vehicle_types, `${id}.applicable_vehicle_types`, 1);
    for (const vt of rec.applicable_vehicle_types || []) {
      if (!VALID_VEHICLE_TYPES.has(vt) || vt === 'both') {
        errors.push(`Unsupported vehicle type "${vt}" in ${collection}/${entry.file}`);
      }
    }

    if (vehicleField && Array.isArray(rec[vehicleField])) {
      for (const vId of rec[vehicleField]) {
        if (!validVehicleIds.has(vId)) {
          errors.push(`Unknown vehicle "${vId}" in ${collection}/${entry.file}`);
        }
      }
    }

    if (Array.isArray(rec.related_components)) {
      for (const cId of rec.related_components) {
        if (!validPartIds.has(cId)) {
          errors.push(`Unknown component "${cId}" in ${collection}/${entry.file}`);
        }
      }
    }

    assertArray(rec.source_references, `${id}.source_references`, 1);
    let hasVerifiedSource = false;
    for (const sRef of rec.source_references || []) {
      const src = approvedSourceMap.get(sRef);
      if (!src) {
        errors.push(`${collection}/${entry.file} references unknown source "${sRef}"`);
      } else if (src.verification_status === 'verified') {
        hasVerifiedSource = true;
      }
    }
    if (rec.verification_status === 'verified' && !hasVerifiedSource) {
      errors.push(`${collection}/${entry.file} is marked verified without a verified source reference`);
    }
  }

  // Ensure no orphan files in records/
  const recordsDir = path.join(knowledgeRoot, collection, 'records');
  if (fs.existsSync(recordsDir)) {
    const indexedFiles = new Set(idx.records.map((r) => path.basename(r.file)));
    for (const file of fs.readdirSync(recordsDir)) {
      if (file.endsWith('.json') && !indexedFiles.has(file)) {
        errors.push(`Unindexed file in ${collection}/records/${file}`);
      }
    }
  }
  return seenIds.size;
}

const trbCount = validateRecordCollection('troubleshooting', 'record_id', 'applicable_models', [
  'problem_title', 'related_systems', 'related_components', 'observable_symptoms',
  'possible_causes', 'cause_explanations', 'follow_up_questions', 'safe_initial_checks',
  'recommended_actions', 'required_tools', 'professional_service_conditions',
]);

const mntCount = validateRecordCollection('maintenance', 'procedure_id', 'applicable_vehicle_models', [
  'title', 'purpose', 'required_tools', 'required_materials', 'difficulty_level',
  'safety_precautions', 'preparation', 'step_by_step_procedure', 'common_mistakes',
  'professional_service_conditions',
]);

const safCount = validateRecordCollection('safety', 'hazard_id', null, [
  'hazard_description', 'observable_warning_signs', 'immediate_safe_actions',
  'actions_to_avoid', 'riding_unsafe', 'professional_assistance_requirements',
]);

const report = {
  validation_date: '2026-11-30',
  ok: errors.length === 0,
  summary: {
    approved_sources: approvedSourceMap.size,
    pending_sources: pendingSources?.pending_sources?.length || 0,
    rejected_or_quarantined_sources: rejectedSources?.rejected_sources?.length || 0,
    vehicles_exported: validVehicleIds.size,
    exported_part_entries: exportedPartEntries,
    unique_part_ids: validPartIds.size,
    manufacturer_manual_documents: manDocIds.size,
    component_knowledge_records: compIds.size,
    troubleshooting_records: trbCount,
    maintenance_records: mntCount,
    safety_records: safCount,
  },
  errors,
  warnings,
};

fs.writeFileSync(path.join(knowledgeRoot, 'validation_report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report, null, 2));

if (errors.length > 0) {
  process.exit(1);
}
