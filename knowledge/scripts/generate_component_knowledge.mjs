import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vehiclesData } from '../../frontend/src/data/vehicles.js';
import { classifySafetyTier } from '../../frontend/src/data/diagnosis.js';
import { BIKE_PART_IDS, BIKE_SPEC, getBlueprintSupportInfo } from '../../frontend/src/data/bikeParts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledgeRoot = path.resolve(__dirname, '..');
const outDir = path.join(knowledgeRoot, 'component_knowledge');
const recordsDir = path.join(outDir, 'records');
fs.mkdirSync(recordsDir, { recursive: true });

const grouped = new Map();

for (const vehicle of vehiclesData) {
  const vType = String(vehicle.type).toLowerCase() === 'scooter' ? 'scooter' : 'motorcycle';
  for (const part of vehicle.parts || []) {
    if (!grouped.has(part.id)) {
      grouped.set(part.id, {
        part,
        entries: [],
      });
    }
    grouped.get(part.id).entries.push({ vehicle, vType, part });
  }
}

const indexRecords = [];

for (const [partId, group] of grouped.entries()) {
  const sample = group.part;
  const vehicleTypes = [...new Set(group.entries.map((e) => e.vType))];
  const applicableModels = group.entries.map((e) => ({
    vehicle_id: e.vehicle.id,
    name: e.vehicle.name,
    make: e.vehicle.make,
    model: e.vehicle.model,
    vehicle_type: e.vType,
  }));

  const support = getBlueprintSupportInfo(partId);
  const safety = classifySafetyTier(sample);

  const vehicleSpecificFacts = {};
  const manufacturerSpecificSpecifications = {};

  for (const { vehicle, part } of group.entries) {
    vehicleSpecificFacts[vehicle.id] = {
      vehicle_name: vehicle.name,
      physical_location: part.location,
      common_symptoms: part.symptoms || 'No specific symptoms recorded in catalogue.',
      inspection_guidance: part.inspectionSteps || [],
      maintenance_interval_catalogue: part.serviceInterval || 'Unavailable — verify against manufacturer manual',
      maintenance_level: part.maintenanceLevel,
      mesh_support: part.meshSupport || support.supportLevel,
      provenance: 'enginium_catalogue',
    };

    // Only attach OEM-verified Hero Splendor+ specs where directly backed by BIKE_SPEC
    const oemSpecs = {};
    if (vehicle.id === 'splendor' && BIKE_PART_IDS.has(partId)) {
      if (partId === 'cylinder-block') oemSpecs.engine_displacement_cc = BIKE_SPEC.engineCc;
      if (partId === 'piston-rings') oemSpecs.bore_stroke_mm = BIKE_SPEC.boreStrokeMm;
      if (partId === 'front-tyre' || partId === 'rear-tyre') {
        oemSpecs.tyre_size = `${BIKE_SPEC.tyreWidthMm}/${BIKE_SPEC.tyreAspectPercent}-${BIKE_SPEC.rimInch}`;
      }
      if (partId === 'rear-brake-drum') oemSpecs.drum_diameter_mm = BIKE_SPEC.rearBrakeDrumMm;
      if (partId === 'chain') oemSpecs.final_drive_teeth = BIKE_SPEC.finalDriveTeeth;
    }

    manufacturerSpecificSpecifications[vehicle.id] = {
      catalogue_specs: part.specifications || {},
      oem_verified_specs: Object.keys(oemSpecs).length > 0 ? oemSpecs : null,
      oem_verification_note: Object.keys(oemSpecs).length > 0
        ? 'Dimensional/sprocket/drum values cross-referenced with Hero Splendor+ FI Owner Manual (Dec 2021, pp. 5-6).'
        : 'Unavailable — verify exact factory tolerances and part numbers against official manufacturer service manual.',
    };
  }

  const hasHeroOemBacking = group.entries.some((e) => e.vehicle.id === 'splendor' && BIKE_PART_IDS.has(partId));
  const sourceRefs = ['src-enginium-vehicles-catalogue', 'src-enginium-catalogue-schema'];
  if (support.supportLevel !== 'none') sourceRefs.push('src-enginium-3d-parts-registry');
  if (hasHeroOemBacking) sourceRefs.push('src-hero-splendor-fi-om-2021');

  const record = {
    component_id: partId,
    component_name: sample.name,
    applicable_models: applicableModels,
    vehicle_types: vehicleTypes,
    system: sample.system,
    category: sample.category,
    subcategory: sample.subcategory,
    general_mechanical_explanation: sample.purpose || sample.function,
    operating_principle: sample.description || sample.function,
    physical_location: sample.location,
    related_components: [...new Set(group.entries.flatMap((e) => e.part.relatedParts || []))],
    common_symptoms: [...new Set(group.entries.map((e) => e.part.symptoms).filter(Boolean))],
    inspection_guidance: sample.inspectionSteps || [],
    maintenance_requirements: {
      service_interval: sample.serviceInterval || 'Unavailable — verify against manufacturer manual',
      required_tools: sample.requiredTools || [],
      maintenance_level: sample.maintenanceLevel,
    },
    safety_considerations: sample.safetyWarnings,
    safety_classification: safety.tier,
    vehicle_specific_facts: vehicleSpecificFacts,
    manufacturer_specific_specifications: manufacturerSpecificSpecifications,
    source_references: sourceRefs,
    verification_status: 'enginium_catalogue',
  };

  const relFile = `records/${partId}.json`;
  fs.writeFileSync(path.join(outDir, relFile), `${JSON.stringify(record, null, 2)}\n`, 'utf8');

  indexRecords.push({
    component_id: partId,
    component_name: sample.name,
    category: sample.category,
    vehicle_types: vehicleTypes,
    safety_classification: safety.tier,
    verification_status: 'enginium_catalogue',
    file: relFile,
  });
}

fs.writeFileSync(
  path.join(outDir, 'index.json'),
  `${JSON.stringify({ collection: 'component_knowledge', record_count: indexRecords.length, records: indexRecords }, null, 2)}\n`,
  'utf8',
);

console.log(JSON.stringify({ ok: true, component_records: indexRecords.length }));
