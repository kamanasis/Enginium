import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vehiclesData } from '../../frontend/src/data/vehicles.js';
import { STANDARD_CATEGORIES } from '../../frontend/src/data/catalogueSchema.js';
import { BIKE_MODEL } from '../../frontend/src/data/bikeParts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const knowledgeRoot = path.resolve(__dirname, '..');
const outRoot = path.join(knowledgeRoot, 'vehicle_catalogues');
const motorcyclesDir = path.join(outRoot, 'motorcycles');
const scootersDir = path.join(outRoot, 'scooters');

fs.mkdirSync(motorcyclesDir, { recursive: true });
fs.mkdirSync(scootersDir, { recursive: true });

const EXPORT_VERSION = '1.0.0';
const EXPORT_DATE = '2026-11-30';
const SOURCE_FILES = [
  'frontend/src/data/vehicles.js',
  'frontend/src/data/catalogueSchema.js',
  'frontend/src/data/bikeParts.js',
];

const manifestEntries = [];
const uniquePartIds = new Set();
let totalComponentCount = 0;

for (const vehicle of vehiclesData) {
  const isScooter = String(vehicle.type).toLowerCase() === 'scooter';
  const subDir = isScooter ? 'scooters' : 'motorcycles';
  const relPath = `${subDir}/${vehicle.id}.json`;
  const targetPath = path.join(outRoot, relPath);

  const parts = Array.isArray(vehicle.parts) ? vehicle.parts : [];
  totalComponentCount += parts.length;
  for (const part of parts) {
    uniquePartIds.add(part.id);
  }

  const payload = {
    export_metadata: {
      export_version: EXPORT_VERSION,
      export_date: EXPORT_DATE,
      source_files: SOURCE_FILES,
      source_schema_version: 'phase-2-catalogue-schema',
      blueprint_model_id: BIKE_MODEL.id,
      provenance_type: 'enginium_catalogue',
      source_references: [
        'src-enginium-vehicles-catalogue',
        'src-enginium-catalogue-schema',
        'src-enginium-3d-parts-registry',
      ],
    },
    vehicle: {
      id: vehicle.id,
      name: vehicle.name,
      make: vehicle.make,
      model: vehicle.model,
      type: vehicle.type,
      engine: vehicle.engine,
      power: vehicle.power,
      specs: vehicle.specs || {},
    },
    parts,
  };

  fs.writeFileSync(targetPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  manifestEntries.push({
    vehicle_id: vehicle.id,
    name: vehicle.name,
    make: vehicle.make,
    model: vehicle.model,
    vehicle_type: isScooter ? 'scooter' : 'motorcycle',
    component_count: parts.length,
    file: relPath,
    provenance_type: 'enginium_catalogue',
    source_references: ['src-enginium-vehicles-catalogue', 'src-enginium-catalogue-schema'],
  });
}

const indexManifest = {
  export_version: EXPORT_VERSION,
  export_date: EXPORT_DATE,
  source_files: SOURCE_FILES,
  source_schema_version: 'phase-2-catalogue-schema',
  standard_categories: STANDARD_CATEGORIES,
  vehicle_count: manifestEntries.length,
  component_count: totalComponentCount,
  unique_component_count: uniquePartIds.size,
  record_count: manifestEntries.length,
  validation_status: 'exported_ready_for_validation',
  vehicles: manifestEntries,
};

fs.writeFileSync(path.join(outRoot, 'index.json'), `${JSON.stringify(indexManifest, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  ok: true,
  vehicle_count: manifestEntries.length,
  component_count: totalComponentCount,
  unique_component_count: uniquePartIds.size,
}));
