import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE_ROOT } from '../config/settings.mjs';
import { APPROVED_STATUSES, validateIngestedDocument } from '../schemas/evidence.mjs';

function readJsonSafe(fullPath) {
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

/**
 * Ingests approved Phase 13 knowledge records deterministically without modifying
 * any source files in knowledge/. Excludes pending, conflicting, outdated, and rejected records.
 */
export function ingestKnowledgeBase(knowledgeRoot = KNOWLEDGE_ROOT) {
  const sourceRegistryPath = path.join(knowledgeRoot, 'source_metadata', 'source_registry.json');
  const sourceRegistry = readJsonSafe(sourceRegistryPath);
  const approvedSources = new Map(
    (sourceRegistry.sources || [])
      .filter((s) => APPROVED_STATUSES.has(s.verification_status))
      .map((s) => [s.source_id, s]),
  );

  const documents = [];
  const rejectedRecords = [];
  const seenDocIds = new Set();
  const duplicateIds = [];

  function registerDoc(doc) {
    if (seenDocIds.has(doc.document_id)) {
      duplicateIds.push(doc.document_id);
      rejectedRecords.push({ document_id: doc.document_id, reason: 'Duplicate document_id' });
      return;
    }
    // Exclude records referencing unapproved/unknown sources
    const validSources = (doc.source_ids || []).filter((id) => approvedSources.has(id));
    if (validSources.length === 0) {
      rejectedRecords.push({ document_id: doc.document_id, reason: 'No approved source_id' });
      return;
    }
    const check = validateIngestedDocument(doc);
    if (!check.valid) {
      rejectedRecords.push({ document_id: doc.document_id || 'unknown', reason: check.reason });
      return;
    }
    seenDocIds.add(doc.document_id);
    documents.push(doc);
  }

  // 1. Ingest Layer 1 Vehicle Catalogues (specs + parts summary per vehicle)
  const catIndex = readJsonSafe(path.join(knowledgeRoot, 'vehicle_catalogues', 'index.json'));
  for (const entry of catIndex.vehicles || []) {
    const relPath = `vehicle_catalogues/${entry.file}`;
    const cat = readJsonSafe(path.join(knowledgeRoot, relPath));
    const v = cat.vehicle;
    const vType = String(v.type).toLowerCase() === 'scooter' ? 'scooter' : 'motorcycle';

    registerDoc({
      document_id: `cat-${v.id}`,
      record_id: v.id,
      file_path: `knowledge/${relPath}`,
      source_ids: cat.export_metadata?.source_references || ['src-enginium-vehicles-catalogue'],
      title: `${v.name} — Vehicle Specifications & Overview`,
      doc_kind: 'vehicle_catalogue',
      vehicle_types: [vType],
      manufacturer: v.make,
      vehicle_models: [v.id, v.model, v.name],
      vehicle_generation: vType === 'scooter' ? 'CVT Scooter' : 'Motorcycle',
      applicable_model_years: [],
      system: 'Vehicle Overview',
      components: (cat.parts || []).map((p) => p.id),
      verification_status: 'enginium_catalogue',
      safety_classification: 'beginner',
      page_or_section: 'Vehicle Specifications',
      content_blocks: [
        {
          section_title: `${v.name} Specifications`,
          text: [
            `Vehicle: ${v.name} (${v.make} ${v.model}, Type: ${v.type})`,
            `Engine: ${v.engine}`,
            `Power: ${v.power}`,
            `Oil Type: ${v.specs?.oilType || 'Unavailable'} | Oil Capacity: ${v.specs?.oilCapacity || 'Unavailable'}`,
            `Spark Plug Gap: ${v.specs?.sparkPlugGap || 'Unavailable'}`,
            `Tyre Pressure Front: ${v.specs?.tirePressureFront || 'Unavailable'} | Rear: ${v.specs?.tirePressureRear || 'Unavailable'}`,
          ].join('\n'),
          safety_note: null,
        },
      ],
    });
  }

  // 2. Ingest Verified Manufacturer Manuals Metadata & Fact Summaries
  const manIndex = readJsonSafe(path.join(knowledgeRoot, 'manufacturer_manuals', 'index.json'));
  for (const entry of manIndex.documents || []) {
    if (entry.verification_status !== 'verified') {
      rejectedRecords.push({ document_id: entry.document_id, reason: 'Non-verified manual excluded' });
      continue;
    }
    const relPath = `manufacturer_manuals/${entry.file}`;
    const doc = readJsonSafe(path.join(knowledgeRoot, relPath));
    const factsText = doc.verified_facts_summary
      ? Object.entries(doc.verified_facts_summary)
          .map(([k, val]) => `${k}: ${typeof val === 'object' ? JSON.stringify(val) : val}`)
          .join('\n')
      : doc.notes;

    registerDoc({
      document_id: `man-${doc.document_id}`,
      record_id: doc.document_id,
      file_path: `knowledge/${relPath}`,
      source_ids: [doc.source_reference],
      title: doc.document_title,
      doc_kind: 'manufacturer_manual',
      vehicle_types: [doc.vehicle_type],
      manufacturer: doc.manufacturer,
      vehicle_models: doc.vehicle_model === 'All Supported Motorcycles and Scooters' ? [] : ['splendor', doc.vehicle_model],
      vehicle_generation: doc.vehicle_generation,
      applicable_model_years: doc.applicable_model_years || [],
      system: 'Official Reference',
      components: [],
      verification_status: doc.verification_status,
      safety_classification: doc.safety_classification,
      page_or_section: doc.page_or_section,
      content_blocks: [
        {
          section_title: `${doc.document_title} (${doc.page_or_section})`,
          text: `${doc.notes}\n${factsText}`,
          safety_note: null,
        },
      ],
    });
  }

  // 3. Ingest Component Knowledge Records (with per-vehicle sections preserved separately)
  const compIndex = readJsonSafe(path.join(knowledgeRoot, 'component_knowledge', 'index.json'));
  for (const entry of compIndex.records || []) {
    const relPath = `component_knowledge/${entry.file}`;
    const rec = readJsonSafe(path.join(knowledgeRoot, relPath));
    const blocks = [
      {
        section_title: `${rec.component_name} — General Explanation & Location`,
        text: [
          `Component: ${rec.component_name} (ID: ${rec.component_id}, Category: ${rec.category}, System: ${rec.system})`,
          `Function: ${rec.general_mechanical_explanation}`,
          `Operating Principle: ${rec.operating_principle}`,
          `Typical Location: ${rec.physical_location}`,
          `Common Symptoms: ${(rec.common_symptoms || []).join('; ')}`,
          `Inspection Guidance: ${(rec.inspection_guidance || []).join(' | ')}`,
          `Related Components: ${(rec.related_components || []).join(', ')}`,
        ].join('\n'),
        safety_note: rec.safety_considerations,
      },
    ];

    // Keep vehicle-specific facts in dedicated chunks so models never mix
    for (const [vehId, facts] of Object.entries(rec.vehicle_specific_facts || {})) {
      const mfgSpec = rec.manufacturer_specific_specifications?.[vehId] || {};
      blocks.push({
        section_title: `${rec.component_name} — ${facts.vehicle_name} Specifics`,
        vehicle_scope_override: [vehId],
        text: [
          `Vehicle: ${facts.vehicle_name} (${vehId})`,
          `Component: ${rec.component_name} (${rec.component_id})`,
          `Location: ${facts.physical_location}`,
          `Symptoms: ${facts.common_symptoms}`,
          `Inspection Steps: ${(facts.inspection_guidance || []).join(' | ')}`,
          `Service Interval: ${facts.maintenance_interval_catalogue}`,
          `Specifications: ${JSON.stringify(mfgSpec.catalogue_specs || {})}`,
          mfgSpec.oem_verified_specs ? `OEM Verified Specs: ${JSON.stringify(mfgSpec.oem_verified_specs)}` : `OEM Note: ${mfgSpec.oem_verification_note}`,
        ].join('\n'),
        safety_note: rec.safety_considerations,
      });
    }

    registerDoc({
      document_id: `comp-${rec.component_id}`,
      record_id: rec.component_id,
      file_path: `knowledge/${relPath}`,
      source_ids: rec.source_references,
      title: `${rec.component_name} (${rec.category})`,
      doc_kind: 'component_knowledge',
      vehicle_types: rec.vehicle_types,
      manufacturer: 'Multiple',
      vehicle_models: (rec.applicable_models || []).map((m) => m.vehicle_id),
      vehicle_generation: 'Model-Mapped',
      applicable_model_years: [],
      system: rec.system,
      components: [rec.component_id, ...(rec.related_components || [])],
      verification_status: rec.verification_status,
      safety_classification: rec.safety_classification,
      page_or_section: rec.system,
      content_blocks: blocks,
    });
  }

  // 4. Ingest Troubleshooting Records
  const trbIndex = readJsonSafe(path.join(knowledgeRoot, 'troubleshooting', 'index.json'));
  for (const entry of trbIndex.records || []) {
    const relPath = `troubleshooting/${entry.file}`;
    const rec = readJsonSafe(path.join(knowledgeRoot, relPath));
    registerDoc({
      document_id: rec.record_id,
      record_id: rec.record_id,
      file_path: `knowledge/${relPath}`,
      source_ids: rec.source_references,
      title: rec.problem_title,
      doc_kind: 'troubleshooting',
      vehicle_types: rec.applicable_vehicle_types,
      manufacturer: 'Multiple',
      vehicle_models: rec.applicable_models,
      vehicle_generation: 'All',
      applicable_model_years: [],
      system: (rec.related_systems || []).join(', '),
      components: rec.related_components,
      verification_status: rec.verification_status,
      safety_classification: rec.safety_classification,
      page_or_section: 'Troubleshooting Procedure',
      content_blocks: [
        {
          section_title: `${rec.problem_title} — Symptoms & Possible Causes`,
          text: [
            `Problem: ${rec.problem_title}`,
            `Vehicle Types: ${rec.applicable_vehicle_types.join(', ')}`,
            `Related Components: ${rec.related_components.join(', ')}`,
            `Observable Symptoms: ${rec.observable_symptoms.join('; ')}`,
            `Possible Causes: ${rec.possible_causes.join('; ')}`,
            `Follow-up Questions: ${rec.follow_up_questions.join(' | ')}`,
          ].join('\n'),
          safety_note: `Professional Service Conditions: ${rec.professional_service_conditions}`,
        },
        {
          section_title: `${rec.problem_title} — Safe Initial Checks & Actions`,
          text: [
            `Safe Initial Checks: ${rec.safe_initial_checks.join(' | ')}`,
            `Recommended Actions: ${rec.recommended_actions.join(' | ')}`,
            `Required Tools: ${rec.required_tools.join(', ')}`,
          ].join('\n'),
          safety_note: `Professional Service Conditions: ${rec.professional_service_conditions}`,
        },
      ],
    });
  }

  // 5. Ingest Maintenance Records
  const mntIndex = readJsonSafe(path.join(knowledgeRoot, 'maintenance', 'index.json'));
  for (const entry of mntIndex.records || []) {
    const relPath = `maintenance/${entry.file}`;
    const rec = readJsonSafe(path.join(knowledgeRoot, relPath));
    const safetyHeader = `Safety Precautions: ${rec.safety_precautions.join(' | ')}`;
    registerDoc({
      document_id: rec.procedure_id,
      record_id: rec.procedure_id,
      file_path: `knowledge/${relPath}`,
      source_ids: rec.source_references,
      title: rec.title,
      doc_kind: 'maintenance',
      vehicle_types: rec.applicable_vehicle_types,
      manufacturer: 'Multiple',
      vehicle_models: rec.applicable_vehicle_models,
      vehicle_generation: 'All',
      applicable_model_years: [],
      system: 'Maintenance',
      components: [],
      verification_status: rec.verification_status,
      safety_classification: rec.safety_classification,
      page_or_section: `Difficulty: ${rec.difficulty_level}`,
      content_blocks: [
        {
          section_title: `${rec.title} — Preparation & Procedure`,
          text: [
            `Procedure: ${rec.title} (Difficulty: ${rec.difficulty_level})`,
            `Purpose: ${rec.purpose}`,
            `Required Tools: ${rec.required_tools.join(', ')}`,
            `Required Materials: ${rec.required_materials.join(', ')}`,
            `Preparation: ${rec.preparation.join(' | ')}`,
            `Steps: ${rec.step_by_step_procedure.join(' | ')}`,
            `Common Mistakes: ${rec.common_mistakes.join(' | ')}`,
          ].join('\n'),
          safety_note: `${safetyHeader} | Professional Service: ${rec.professional_service_conditions}`,
        },
      ],
    });
  }

  // 6. Ingest Safety Records
  const safIndex = readJsonSafe(path.join(knowledgeRoot, 'safety', 'index.json'));
  for (const entry of safIndex.records || []) {
    const relPath = `safety/${entry.file}`;
    const rec = readJsonSafe(path.join(knowledgeRoot, relPath));
    registerDoc({
      document_id: rec.hazard_id,
      record_id: rec.hazard_id,
      file_path: `knowledge/${relPath}`,
      source_ids: rec.source_references,
      title: `Safety Hazard: ${rec.hazard_id}`,
      doc_kind: 'safety',
      vehicle_types: rec.applicable_vehicle_types,
      manufacturer: 'Generic Two-Wheeler',
      vehicle_models: [],
      vehicle_generation: 'All',
      applicable_model_years: [],
      system: 'Safety',
      components: [],
      verification_status: rec.verification_status,
      safety_classification: rec.safety_classification,
      page_or_section: rec.riding_unsafe ? 'DO NOT RIDE' : 'Safety Precaution',
      content_blocks: [
        {
          section_title: `Safety Hazard — ${rec.hazard_id}`,
          text: [
            `Hazard: ${rec.hazard_description}`,
            `Riding Unsafe: ${rec.riding_unsafe ? 'YES - DO NOT RIDE' : 'Follow precaution'}`,
            `Warning Signs: ${rec.observable_warning_signs.join('; ')}`,
            `Immediate Safe Actions: ${rec.immediate_safe_actions.join(' | ')}`,
            `Actions to Avoid: ${rec.actions_to_avoid.join(' | ')}`,
            `Professional Assistance: ${rec.professional_assistance_requirements}`,
          ].join('\n'),
          safety_note: rec.riding_unsafe ? 'CRITICAL: Riding is unsafe. Stop and seek qualified assistance.' : null,
        },
      ],
    });
  }

  return {
    documents,
    rejectedRecords,
    duplicateIds,
    approvedSourcesCount: approvedSources.size,
  };
}
