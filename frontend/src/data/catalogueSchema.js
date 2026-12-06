import { BIKE_PART_IDS, getBlueprintSupportInfo } from './bikeParts.js';

export const STANDARD_CATEGORIES = [
  'Engine & Internals',
  'Fuel & Intake',
  'Exhaust System',
  'Clutch & Transmission',
  'Braking System',
  'Electrical & Ignition',
  'Cooling & Lubrication',
  'Wheels & Tyres',
  'Suspension & Steering',
  'Frame & Body',
  'Controls & Accessories',
];

const STANDARD_CATEGORY_SET = new Set(STANDARD_CATEGORIES);

const MAINTENANCE_LEVEL_MAP = {
  'Owner visual inspection': 'Owner visual inspection',
  'Basic DIY': 'Basic maintenance',
  'Basic maintenance': 'Basic maintenance',
  Yellow: 'Experienced mechanical',
  'Moderate DIY': 'Experienced mechanical',
  'Experienced mechanical': 'Experienced mechanical',
  Workshop: 'Qualified technician',
  'Qualified technician': 'Qualified technician',
};

const SYSTEM_BY_CATEGORY = {
  'Engine & Internals': 'Powertrain & Valvetrain',
  'Fuel & Intake': 'Fuel Delivery & Air Induction',
  'Exhaust System': 'Exhaust & Emissions Control',
  'Clutch & Transmission': 'Clutch & Final Drivetrain',
  'Braking System': 'Hydraulic / Mechanical Braking',
  'Electrical & Ignition': 'Charging, Starting & Ignition',
  'Cooling & Lubrication': 'Thermal Management & Lubrication',
  'Wheels & Tyres': 'Rolling Stock & Hub Bearings',
  'Suspension & Steering': 'Damping & Steering Geometry',
  'Frame & Body': 'Chassis & Bodywork',
  'Controls & Accessories': 'Rider Controls & Instrumentation',
};

const DEFAULT_LOCATION_BY_ID = {
  'spark-plug': 'Cylinder head combustion chamber port',
  'piston-rings': 'Inside cylinder barrel bore',
  'cylinder-block': 'Center engine block above crankcase',
  'valves-tappets': 'Upper cylinder head under rocker cover',
  'camshaft-timing': 'Cylinder head top end and timing side cavity',
  crankshaft: 'Lower crankcase split assembly',
  'engine-oil': 'Engine crankcase sump & oil filter housing',
  'oil-filter': 'Engine crankcase right filter cover / spin-on mount',
  'oil-cooler': 'Front downtube frame ahead of cylinder head',
  'cooling-fan': 'Right side engine shroud cover',
  'air-filter': 'Airbox housing behind side utility panel',
  carburetor: 'Intake manifold behind cylinder head',
  'carburetor-fi': 'Intake tract between airbox and cylinder head',
  'throttle-body': 'Intake manifold downstream of airbox',
  'fuel-cock': 'Lower left edge of fuel tank petcock boss',
  'fuel-pump': 'Submerged inside fuel tank lower assembly',
  'fuel-tank': 'Upper main backbone above engine',
  'exhaust-muffler': 'Cylinder head exhaust port along lower side frame',
  'catalytic-converter': 'Mid-pipe header chamber ahead of silencer',
  'oxygen-sensor': 'Threaded bung on exhaust header pipe',
  'clutch-assembly': 'Right crankcase clutch cover housing',
  'clutch-cable': 'Left handlebar perch routed to crankcase release arm',
  'centrifugal-clutch': 'Rear driven pulley inside left CVT transmission case',
  'clutch-bell': 'Outer drum over CVT centrifugal clutch shoes',
  'variator-rollers': 'Front drive pulley inside left CVT transmission case',
  'v-belt': 'Left CVT transmission case between variator and driven pulley',
  gearbox: 'Rear crankcase transmission cavity',
  'final-gearbox': 'Rear axle left reduction gear housing',
  chain: 'Left side running between front and rear sprockets',
  'cush-drive': 'Rear wheel hub beneath sprocket carrier',
  'front-brake-disc': 'Front wheel hub & lower fork caliper bracket',
  'rear-brake-disc': 'Rear wheel hub & swingarm caliper carrier',
  'brake-pads': 'Front/rear hydraulic brake caliper body',
  'front-drum-brake': 'Front wheel hub backing plate',
  'rear-brake-drum': 'Rear wheel hub backing plate',
  'rear-drum-brake': 'Rear wheel hub backing plate',
  'cbs-equalizer': 'Steering neck / front apron brake equalizer bracket',
  'brake-cable-rod': 'Right footpeg brake pedal linked to rear hub lever arm',
  'brake-rod-linkage': 'Right footpeg brake pedal linked to rear hub lever arm',
  'rear-brake-cable': 'Left handlebar lever routed to rear drum cam',
  'telescopic-forks': 'Front steering triple clamps to front axle',
  'front-telescopic-forks': 'Front steering triple clamps to front axle',
  'rear-shock-absorbers': 'Twin dampers between swingarm and rear sub-frame',
  'rear-nitrox-shocks': 'Twin gas-charged dampers at swingarm & sub-frame',
  'rear-shock-absorber': 'Left side damper between crankcase and frame',
  swingarm: 'Pivots behind engine crankcase to rear axle',
  'steering-bearings': 'Frame headstock steering stem column',
  'front-tyre': 'Front axle between telescopic fork lowers',
  'front-wheel': 'Front axle between telescopic fork lowers',
  'rear-tyre': 'Rear swingarm / final-drive axle',
  'rear-wheel': 'Rear swingarm / final-drive axle',
  'wheel-bearings': 'Pressed inside front and rear wheel hub bores',
  battery: 'Battery tray behind side panel or under-seat/front bay',
  'stator-magneto': 'Left crankcase generator cover around flywheel',
  'regulator-rectifier': 'Frame-mounted finned unit under tank / side panel',
  'starter-motor': 'Mounted against upper/rear crankcase starter drive',
  'acg-starter': 'Crankshaft right end combining stator & silent starter',
  'ignition-coil': 'Mounted under fuel tank backbone above spark plug',
  'cdi-unit': 'Beneath side cover or seat electrical tray',
  'cdi-bcu': 'Protected electronics bay under seat / side panel',
  'ecu-module': 'Weather-sealed engine control bay near battery/throttle body',
  'wiring-harness': 'Routed along main frame spine, headstock, and tail',
  'headlight-assembly': 'Front fork stays / nacelle or front cowl',
  'led-headlight': 'Front handlebar / apron cowl housing',
  'instrument-cluster': 'Upper triple clamp / cockpit cowl above headlamp',
  'switchgear-throttle': 'Left and right handlebar grips & control pods',
  'multi-switchgear': 'Handlebar cubes & front apron ignition lock cylinder',
  'main-chassis': 'Central structural frame connecting headstock to sub-frame',
  'chassis-frame': 'Central underbone / tubular frame beneath bodywork',
  'body-panels': 'Side panels, front apron, floorboard, and mudguards',
  'stands-footpegs': 'Lower central frame crossmember & rider brackets',
  'center-side-stand': 'Lower center-frame pivot brackets & side-stand switch',
};

const RELATED_PRIORITY = {
  'spark-plug': ['ignition-coil', 'air-filter', 'carburetor', 'carburetor-fi', 'throttle-body', 'battery'],
  'engine-oil': ['oil-filter', 'oil-cooler', 'piston-rings', 'clutch-assembly', 'valves-tappets'],
  'oil-filter': ['engine-oil', 'oil-cooler'],
  'oil-cooler': ['engine-oil', 'oil-filter', 'cylinder-block'],
  'cooling-fan': ['cylinder-block', 'engine-oil'],
  'piston-rings': ['cylinder-block', 'valves-tappets', 'engine-oil', 'crankshaft'],
  'cylinder-block': ['piston-rings', 'valves-tappets', 'spark-plug', 'engine-oil'],
  'valves-tappets': ['camshaft-timing', 'cylinder-block', 'spark-plug'],
  'camshaft-timing': ['valves-tappets', 'crankshaft', 'cylinder-block'],
  crankshaft: ['piston-rings', 'camshaft-timing', 'gearbox', 'clutch-assembly'],
  'air-filter': ['carburetor', 'carburetor-fi', 'throttle-body', 'spark-plug'],
  carburetor: ['air-filter', 'fuel-cock', 'spark-plug', 'throttle-body'],
  'carburetor-fi': ['air-filter', 'fuel-cock', 'fuel-tank', 'spark-plug', 'oxygen-sensor'],
  'throttle-body': ['air-filter', 'fuel-pump', 'ecu-module', 'oxygen-sensor', 'spark-plug'],
  'fuel-cock': ['fuel-tank', 'carburetor', 'carburetor-fi'],
  'fuel-pump': ['fuel-tank', 'throttle-body', 'ecu-module', 'battery'],
  'fuel-tank': ['fuel-pump', 'fuel-cock', 'throttle-body', 'carburetor', 'carburetor-fi'],
  'exhaust-muffler': ['catalytic-converter', 'oxygen-sensor', 'cylinder-block'],
  'catalytic-converter': ['exhaust-muffler', 'oxygen-sensor'],
  'oxygen-sensor': ['exhaust-muffler', 'catalytic-converter', 'throttle-body', 'ecu-module'],
  chain: ['cush-drive', 'clutch-assembly', 'gearbox', 'swingarm', 'rear-tyre', 'rear-wheel'],
  'cush-drive': ['chain', 'rear-tyre', 'rear-wheel', 'gearbox'],
  'clutch-assembly': ['clutch-cable', 'gearbox', 'engine-oil', 'chain'],
  'clutch-cable': ['clutch-assembly', 'switchgear-throttle', 'gearbox'],
  gearbox: ['clutch-assembly', 'chain', 'crankshaft'],
  'variator-rollers': ['v-belt', 'centrifugal-clutch', 'final-gearbox'],
  'v-belt': ['variator-rollers', 'centrifugal-clutch', 'clutch-bell', 'final-gearbox'],
  'centrifugal-clutch': ['clutch-bell', 'v-belt', 'variator-rollers', 'final-gearbox'],
  'clutch-bell': ['centrifugal-clutch', 'v-belt', 'final-gearbox'],
  'final-gearbox': ['v-belt', 'centrifugal-clutch', 'rear-wheel'],
  'front-brake-disc': ['brake-pads', 'front-tyre', 'telescopic-forks', 'front-telescopic-forks'],
  'rear-brake-disc': ['brake-pads', 'rear-tyre', 'swingarm'],
  'brake-pads': ['front-brake-disc', 'rear-brake-disc', 'brake-cable-rod'],
  'front-drum-brake': ['cbs-equalizer', 'rear-drum-brake', 'front-wheel', 'rear-brake-cable'],
  'rear-drum-brake': ['cbs-equalizer', 'front-drum-brake', 'rear-wheel', 'rear-brake-cable'],
  'rear-brake-drum': ['brake-cable-rod', 'brake-rod-linkage', 'rear-tyre', 'rear-wheel'],
  'cbs-equalizer': ['front-drum-brake', 'rear-drum-brake', 'rear-brake-cable'],
  'brake-cable-rod': ['rear-brake-drum', 'stands-footpegs'],
  'brake-rod-linkage': ['rear-brake-drum', 'stands-footpegs'],
  'rear-brake-cable': ['rear-drum-brake', 'cbs-equalizer', 'multi-switchgear'],
  'telescopic-forks': ['steering-bearings', 'front-tyre', 'front-brake-disc', 'wheel-bearings'],
  'front-telescopic-forks': ['steering-bearings', 'front-wheel', 'front-drum-brake', 'front-brake-disc'],
  'rear-shock-absorbers': ['swingarm', 'rear-tyre', 'rear-wheel'],
  'rear-nitrox-shocks': ['swingarm', 'rear-wheel', 'cush-drive'],
  'rear-shock-absorber': ['rear-wheel', 'chassis-frame'],
  swingarm: ['rear-shock-absorbers', 'rear-nitrox-shocks', 'chain', 'rear-tyre', 'rear-wheel'],
  'steering-bearings': ['telescopic-forks', 'front-telescopic-forks', 'switchgear-throttle', 'wheel-bearings'],
  'front-tyre': ['rear-tyre', 'wheel-bearings', 'front-brake-disc', 'telescopic-forks'],
  'front-wheel': ['rear-wheel', 'wheel-bearings', 'front-drum-brake', 'front-brake-disc'],
  'rear-tyre': ['front-tyre', 'wheel-bearings', 'chain', 'cush-drive', 'rear-brake-disc', 'rear-brake-drum'],
  'rear-wheel': ['front-wheel', 'wheel-bearings', 'cush-drive', 'chain', 'final-gearbox', 'rear-drum-brake'],
  'wheel-bearings': ['front-tyre', 'rear-tyre', 'front-wheel', 'rear-wheel', 'steering-bearings'],
  battery: ['stator-magneto', 'regulator-rectifier', 'starter-motor', 'acg-starter', 'wiring-harness', 'ecu-module'],
  'stator-magneto': ['regulator-rectifier', 'battery', 'wiring-harness'],
  'regulator-rectifier': ['stator-magneto', 'battery', 'wiring-harness', 'headlight-assembly'],
  'starter-motor': ['battery', 'wiring-harness', 'acg-starter'],
  'acg-starter': ['battery', 'ecu-module', 'wiring-harness'],
  'ignition-coil': ['spark-plug', 'cdi-unit', 'cdi-bcu', 'ecu-module', 'wiring-harness'],
  'cdi-unit': ['ignition-coil', 'stator-magneto', 'spark-plug', 'wiring-harness'],
  'cdi-bcu': ['ignition-coil', 'stator-magneto', 'spark-plug', 'wiring-harness'],
  'ecu-module': ['throttle-body', 'oxygen-sensor', 'fuel-pump', 'ignition-coil', 'battery', 'wiring-harness'],
  'wiring-harness': ['battery', 'regulator-rectifier', 'ecu-module', 'headlight-assembly'],
  'headlight-assembly': ['battery', 'regulator-rectifier', 'wiring-harness', 'switchgear-throttle'],
  'led-headlight': ['battery', 'acg-starter', 'wiring-harness', 'multi-switchgear'],
  'instrument-cluster': ['wiring-harness', 'battery', 'front-tyre', 'front-wheel', 'switchgear-throttle'],
  'switchgear-throttle': ['clutch-cable', 'throttle-body', 'carburetor', 'carburetor-fi', 'wiring-harness'],
  'multi-switchgear': ['led-headlight', 'rear-brake-cable', 'wiring-harness', 'instrument-cluster'],
  'main-chassis': ['stands-footpegs', 'swingarm', 'steering-bearings'],
  'chassis-frame': ['center-side-stand', 'body-panels', 'stands-footpegs', 'swingarm'],
  'body-panels': ['chassis-frame', 'air-filter', 'fuel-tank'],
  'stands-footpegs': ['main-chassis', 'chassis-frame', 'brake-cable-rod', 'brake-rod-linkage'],
  'center-side-stand': ['chassis-frame', 'ecu-module', 'engine-oil'],
};

function defaultVehicleCompatibility(vehicle) {
  if (vehicle.id === 'splendor') {
    return 'Hero Splendor Plus (exact model year / BS4 Carburetor vs BS6 i3s FI trim not pinned; verify front drum vs optional disc hardware on actual bike)';
  }
  if (vehicle.id === 'activa') {
    return 'Honda Activa 6G (BS6 109.5cc eSP PGM-FI, 130mm CBS Drum Brakes; STD / DLX / Smart variant trim details unpinned)';
  }
  if (vehicle.id === 'pulsar') {
    return 'Bajaj Pulsar 150 (BS4 Carbureted Twin-Spark vs BS6 Fuel-Injected Single-Channel ABS variants differ; confirm actual trim before ordering parts)';
  }
  if (vehicle.id === 'classic350') {
    return 'Royal Enfield Classic 350 (2021+ J-Series 349cc SOHC EFI platform; single-channel rear drum vs dual-channel rear disc ABS depends on variant)';
  }
  if (vehicle.id === 'continental-gt-650') {
    return 'Royal Enfield Continental GT 650 (648cc Parallel-Twin SOHC; spoked vs 2023+ alloy wheel & halogen vs LED headlamp vary by model year)';
  }
  if (vehicle.id === 'hunter-350') {
    return 'Royal Enfield Hunter 350 (J-Series 349cc; Metro Dual-Channel ABS 17" Alloys vs Retro Single-Channel ABS Spoked / Rear Drum trim differ)';
  }
  return `${vehicle?.name || 'Vehicle'} (verify model year and trim compatibility)`;
}

function resolveStandardCategory(part) {
  if (STANDARD_CATEGORY_SET.has(part.category)) return part.category;
  const id = part.id;
  if (['engine-oil', 'oil-filter', 'oil-cooler', 'cooling-fan'].includes(id)) return 'Cooling & Lubrication';
  if (['exhaust-muffler', 'catalytic-converter', 'oxygen-sensor'].includes(id)) return 'Exhaust System';
  if (['air-filter', 'carburetor', 'carburetor-fi', 'throttle-body', 'fuel-cock', 'fuel-pump', 'fuel-tank'].includes(id)) return 'Fuel & Intake';
  if (['main-chassis', 'chassis-frame', 'body-panels', 'stands-footpegs', 'center-side-stand'].includes(id)) return 'Frame & Body';
  if (['switchgear-throttle', 'multi-switchgear', 'instrument-cluster'].includes(id)) return 'Controls & Accessories';

  const byOldCat = {
    Engine: 'Engine & Internals',
    Transmission: 'Clutch & Transmission',
    Brakes: 'Braking System',
    Electrical: 'Electrical & Ignition',
    Wheels: 'Wheels & Tyres',
    Suspension: 'Suspension & Steering',
    Chassis: 'Frame & Body',
    'Fuel & Exhaust': 'Fuel & Intake',
  };
  return byOldCat[part.category] || 'Engine & Internals';
}

function defaultSubcategory(part, standardCat, vehicle) {
  if (part.subcategory) return part.subcategory;
  const id = part.id;
  const isScooter = vehicle?.type?.toLowerCase() === 'scooter';
  if (isScooter && ['variator-rollers', 'v-belt', 'centrifugal-clutch', 'clutch-bell'].includes(id)) {
    return 'CVT Transmission';
  }
  if (isScooter && id === 'final-gearbox') return 'Scooter Final Reduction';
  if (isScooter && ['front-drum-brake', 'rear-drum-brake', 'cbs-equalizer', 'rear-brake-cable'].includes(id)) {
    return 'Combi-Brake System (CBS)';
  }
  if (standardCat === 'Engine & Internals') {
    if (['valves-tappets', 'camshaft-timing'].includes(id)) return 'Valvetrain & Timing';
    if (id === 'spark-plug') return 'Combustion Ignition Interface';
    return 'Core Cylinder & Crankcase';
  }
  if (standardCat === 'Fuel & Intake') {
    if (['fuel-tank', 'fuel-cock', 'fuel-pump'].includes(id)) return 'Fuel Storage & Supply';
    if (id === 'air-filter') return 'Air Filtration';
    return 'Fuel Metering';
  }
  if (standardCat === 'Exhaust System') {
    return id === 'exhaust-muffler' ? 'Header & Muffler' : 'Emissions & Lambda Control';
  }
  if (standardCat === 'Clutch & Transmission') {
    if (['clutch-assembly', 'clutch-cable'].includes(id)) return 'Clutch System';
    if (['chain', 'cush-drive'].includes(id)) return 'Final Chain Drive';
    return 'Gearbox & Reduction';
  }
  if (standardCat === 'Braking System') {
    if (['front-brake-disc', 'rear-brake-disc', 'brake-pads'].includes(id)) return 'Disc & Hydraulic System';
    return 'Drum & Mechanical Linkage';
  }
  if (standardCat === 'Electrical & Ignition') {
    if (['battery', 'stator-magneto', 'regulator-rectifier', 'starter-motor', 'acg-starter'].includes(id)) {
      return 'Charging & Starting';
    }
    if (['ignition-coil', 'cdi-unit', 'cdi-bcu', 'ecu-module'].includes(id)) return 'Ignition & Engine Management';
    if (['headlight-assembly', 'led-headlight'].includes(id)) return 'Lighting';
    return 'Wiring & Protection';
  }
  if (standardCat === 'Cooling & Lubrication') {
    return ['cooling-fan', 'oil-cooler'].includes(id) ? 'Thermal Cooling' : 'Engine Lubrication';
  }
  if (standardCat === 'Wheels & Tyres') {
    return id === 'wheel-bearings' ? 'Hub Bearings' : 'Wheels & Tyres';
  }
  if (standardCat === 'Suspension & Steering') {
    if (id === 'steering-bearings') return 'Steering Head';
    if (['telescopic-forks', 'front-telescopic-forks'].includes(id)) return 'Front Suspension';
    return 'Rear Suspension & Swingarm';
  }
  if (standardCat === 'Frame & Body') {
    if (['stands-footpegs', 'center-side-stand'].includes(id)) return 'Stands & Rider Mounts';
    return 'Chassis & Bodywork';
  }
  return ['instrument-cluster'].includes(id) ? 'Instrumentation' : 'Handlebar Controls';
}

function defaultInspectionSteps(part, category) {
  if (Array.isArray(part.inspectionSteps) && part.inspectionSteps.length > 0) {
    return part.inspectionSteps;
  }
  const steps = Array.isArray(part.diySteps) ? part.diySteps : [];
  if (steps.length > 0) {
    return steps.slice(0, 2);
  }
  return [
    `Perform an owner-level visual check of the ${part.name} for leaks, loose fasteners, or physical damage.`,
    `If symptoms persist (${part.symptoms || 'abnormal noise or poor response'}), consult a qualified technician or the owner manual for ${category} tolerances.`,
  ];
}

function defaultSpecifications(part, vehicle) {
  if (part.specifications && typeof part.specifications === 'object') {
    return part.specifications;
  }
  const specs = vehicle?.specs || {};
  if (part.id === 'spark-plug') {
    return {
      'Electrode Gap': specs.sparkPlugGap || 'Unavailable — verify in owner manual',
      ...(vehicle.id === 'pulsar' ? { Configuration: 'Twin-Spark (DTS-i)' } : {}),
      ...(vehicle.id === 'continental-gt-650' ? { Configuration: 'Twin Cylinder (Dual NGK CR8E)' } : {}),
    };
  }
  if (part.id === 'engine-oil') {
    return {
      'Oil Grade': specs.oilType || 'Unavailable — verify in owner manual',
      'Service Capacity': specs.oilCapacity || 'Unavailable — verify in owner manual',
    };
  }
  if (part.id === 'front-tyre' || part.id === 'front-wheel') {
    return {
      'Cold Front Pressure': specs.tirePressureFront || 'Unavailable — verify placard/manual',
    };
  }
  if (part.id === 'rear-tyre' || part.id === 'rear-wheel') {
    return {
      'Cold Rear Pressure': specs.tirePressureRear || 'Unavailable — verify placard/manual',
    };
  }
  return {
    'Model Reference': vehicle?.engine || 'See vehicle specification',
    'Factory Tolerances': 'Unavailable — verify against official manufacturer service manual',
  };
}

function defaultManufacturerReference(part, vehicle) {
  if (part.manufacturerReference) return part.manufacturerReference;
  const intervalText = String(part.interval || part.serviceInterval || '');
  if (intervalText.toLowerCase().includes('unavailable')) {
    return 'Architecture & safety guidance compiled for Enginium; exact factory intervals, tolerances, and service procedures remain unverified — consult official owner manual.';
  }
  if (vehicle.id === 'splendor' && BIKE_PART_IDS.has(part.id)) {
    return 'Platform layout cross-referenced with Hero Splendor+ manual & general commuter service practices; confirm year/variant tolerances in manual.';
  }
  return 'Vehicle-specific educational summary; confirm exact part numbers, torque specs, and service limits in the official OEM manual.';
}

/**
 * Standardizes every part in a built-in vehicle to the Phase 2 component schema
 * while keeping legacy fields (`function`, `tools`, `safety`, `interval`, `cost`, `difficulty`)
 * intact for backwards compatibility with all views and diagnostics.
 */
export function enrichVehicleCatalogue(vehicle) {
  const rawParts = Array.isArray(vehicle?.parts) ? vehicle.parts : [];
  const validIds = new Set(rawParts.map((p) => p.id));
  const fallbackCompat = defaultVehicleCompatibility(vehicle);

  const parts = rawParts.map((raw) => {
    const category = resolveStandardCategory(raw);
    const subcategory = defaultSubcategory(raw, category, vehicle);
    const support = getBlueprintSupportInfo(raw.id);
    const purpose = raw.purpose || raw.function || 'Component function unavailable.';
    const description = raw.description || raw.function || purpose;
    const toolsList = Array.isArray(raw.requiredTools)
      ? raw.requiredTools
      : Array.isArray(raw.tools)
        ? raw.tools
        : [];
    const safetyText = raw.safetyWarnings || raw.safety || 'Confirm the engine is off and cool before performing any inspection.';
    const intervalText = raw.serviceInterval || raw.interval || 'Unavailable — verify against manufacturer manual';
    const costText = raw.estimatedCost || raw.cost || 'Unavailable — confirm with authorized service';
    const maintenanceLevel = raw.maintenanceLevel || MAINTENANCE_LEVEL_MAP[raw.difficulty] || 'Basic maintenance';

    const candidateRelated = Array.isArray(raw.relatedParts) && raw.relatedParts.length > 0
      ? raw.relatedParts
      : (RELATED_PRIORITY[raw.id] || []);
    const relatedParts = [...new Set(candidateRelated)].filter((relId) => relId !== raw.id && validIds.has(relId)).slice(0, 4);

    return {
      ...raw,
      category,
      subcategory,
      description,
      purpose,
      function: raw.function || purpose,
      system: raw.system || SYSTEM_BY_CATEGORY[category] || category,
      location: raw.location || DEFAULT_LOCATION_BY_ID[raw.id] || 'Refer to workshop manual assembly diagram',
      vehicleCompatibility: raw.vehicleCompatibility || fallbackCompat,
      image: raw.image || null,
      meshId: support.meshId,
      meshSupport: support.supportLevel,
      is3dSelectable: support.isIndependentlySelectable,
      specifications: defaultSpecifications(raw, vehicle),
      inspectionSteps: defaultInspectionSteps(raw, category),
      diySteps: Array.isArray(raw.diySteps) ? raw.diySteps : [],
      tools: toolsList,
      requiredTools: toolsList,
      safety: safetyText,
      safetyWarnings: safetyText,
      maintenanceLevel,
      interval: intervalText,
      serviceInterval: intervalText,
      cost: costText,
      estimatedCost: costText,
      relatedParts,
      manufacturerReference: defaultManufacturerReference(raw, vehicle),
    };
  });

  return {
    ...vehicle,
    parts,
  };
}
