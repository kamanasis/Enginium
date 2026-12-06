export const SUPPORTED_HUD_VEHICLES = new Set([
  'splendor',
  'activa',
  'pulsar',
  'classic350',
  'continental-gt-650',
  'hunter-350',
]);

/**
 * Resolves curated subsystem partIds against the active vehicle's genuine catalogue,
 * collecting valid part objects and deduplicated common symptoms without fabricating data.
 */
export function resolveSubsystemCatalogueData(partIds, vehicleParts) {
  const parts = Array.isArray(vehicleParts) ? vehicleParts : [];
  if (!Array.isArray(partIds) || parts.length === 0) {
    return { components: [], symptoms: [], inspectionPoints: [] };
  }
  const byId = new Map(parts.map((part) => [part.id, part]));
  const components = [];
  const symptomSet = new Set();
  const inspectionSet = new Set();

  for (const id of partIds) {
    const part = byId.get(id);
    if (!part) continue;
    components.push(part);
    if (typeof part.symptoms === 'string' && part.symptoms.trim()) {
      symptomSet.add(part.symptoms.trim());
    }
    if (Array.isArray(part.inspectionSteps) && part.inspectionSteps[0]) {
      inspectionSet.add(part.inspectionSteps[0].trim());
    }
  }

  return {
    components,
    symptoms: Array.from(symptomSet).slice(0, 4),
    inspectionPoints: Array.from(inspectionSet).slice(0, 3),
  };
}

/**
 * Builds model-specific HUD observations (wireframe hotspot regions) and ordered subsystems
 * grounded in actual vehicle catalogue specs. Never fabricates live telemetry or fault codes.
 */
export function getVehicleDiagnosticsConfig(vehicle) {
  const specs = vehicle?.specs || {};
  const vehicleId = vehicle?.id;
  const parts = Array.isArray(vehicle?.parts) ? vehicle.parts : [];
  const isCustomOrUnsupported =
    !vehicle ||
    vehicle.source === 'session' ||
    vehicle.type?.toLowerCase() === 'car' ||
    !SUPPORTED_HUD_VEHICLES.has(vehicleId);

  if (isCustomOrUnsupported) {
    const profileType = vehicle?.type || 'Custom profile';
    return {
      isSupported: false,
      chassisType: `${profileType} · Unmapped Profile`,
      coolingType: vehicle?.engine || 'Engine specification unavailable',
      driveType: 'No verified platform map',
      defaultNotice: `Diagnostic HUD blueprint unavailable for ${vehicle?.name || 'this custom vehicle'}`,
      noticeCopy:
        'Custom profiles and unsupported vehicle classes do not have an instrumented schematic map or OEM maintenance data. Values marked Unavailable must be verified from the manufacturer manual.',
      observations: {
        engine: {
          title: 'Engine & Lubrication Profile',
          status: 'Unsupported',
          tone: 'warning',
          position: { top: '48%', left: '42%' },
          partIds: ['spark-plug', 'engine-oil', 'cylinder-block', 'valves-tappets'],
          description: 'No OEM engine diagnostic map is registered for this profile.',
          detail:
            'Confirm exact oil grade, sump capacity, and cooling type from the owner manual before servicing.',
          metrics: [
            ['Oil grade', specs.oilType || 'Unavailable', 'Manual entry'],
            ['Sump capacity', specs.oilCapacity || 'Unavailable', 'Manual entry'],
            ['Telemetry link', 'Not connected (offline)', 'Frontend state'],
          ],
        },
        brakes: {
          title: 'Brakes & Tire Profile',
          status: 'Unsupported',
          tone: 'warning',
          position: { top: '56%', left: '18%' },
          partIds: ['front-brake-disc', 'brake-pads', 'rear-brake-drum', 'front-tyre', 'rear-tyre'],
          description: 'Braking hardware and wheel geometry are unmapped for this vehicle.',
          detail:
            'Manually inspect brake fluid, pad/shoe wear, and cold tire pressures against the vehicle placard.',
          metrics: [
            ['Front tire', specs.tirePressureFront || 'Unavailable', 'Manual entry'],
            ['Rear tire', specs.tirePressureRear || 'Unavailable', 'Manual entry'],
            ['Inspection', 'Manual check required', 'Reference guidance'],
          ],
        },
        controls: {
          title: 'Electrical & Controls',
          status: 'Unsupported',
          tone: 'warning',
          position: { top: '28%', left: '50%' },
          partIds: ['battery', 'wiring-harness', 'ignition-coil'],
          description: 'No wiring harness or ECU layout is available for this profile.',
          detail:
            'Verify battery health, lighting, and control cable free-play manually; no live sensor feed is connected.',
          metrics: [
            ['Vehicle type', profileType, 'Profile entry'],
            ['Powertrain', vehicle?.engine || 'Unavailable', 'Profile entry'],
            ['Sensor feed', 'Offline / unmapped', 'Frontend state'],
          ],
        },
        fuel: {
          title: 'Fuel & Air Intake',
          status: 'Unsupported',
          tone: 'warning',
          position: { top: '34%', left: '34%' },
          partIds: ['carburetor', 'throttle-body', 'air-filter', 'fuel-tank'],
          description: 'Fuel metering and air-box specifications are not bundled for this profile.',
          detail:
            'Check air-filter cleanliness and fuel line condition physically using the owner manual.',
          metrics: [
            ['Spark gap', specs.sparkPlugGap || 'Unavailable', 'Manual entry'],
            ['Catalogue parts', `${parts.length} linked`, 'Profile data'],
            ['Mapping status', 'Unsupported', 'Frontend state'],
          ],
        },
      },
      subsystems: [
        {
          id: 'powertrain',
          title: 'Powertrain & Engine Oil',
          description: vehicle?.engine || 'OEM powertrain details unavailable for custom profile.',
          status: 'Unsupported',
          tone: 'warning',
          iconKey: 'wrench',
          observation: 'engine',
        },
        {
          id: 'fuel',
          title: 'Fuel & Air Intake',
          description: 'No OEM fuel-metering schedule loaded; confirm filter & lines physically.',
          status: 'Unsupported',
          tone: 'warning',
          iconKey: 'fuel',
          observation: 'fuel',
        },
        {
          id: 'brakes',
          title: 'Brakes & Tires',
          description: 'Manual physical check required; no platform schematic loaded.',
          status: 'Unsupported',
          tone: 'warning',
          iconKey: 'disc',
          observation: 'brakes',
        },
        {
          id: 'electrical',
          title: 'Electrical & Controls',
          description: 'Manual check required; live diagnostics unavailable.',
          status: 'Unsupported',
          tone: 'warning',
          iconKey: 'battery',
          observation: 'controls',
        },
      ],
    };
  }

  if (vehicleId === 'activa' || vehicle?.type?.toLowerCase() === 'scooter') {
    return {
      isSupported: true,
      chassisType: 'Underbone Monocoque Step-Through',
      coolingType: '109.5cc Fan-Cooled ESP Single',
      driveType: 'CVT V-Belt & Centrifugal Variator',
      defaultNotice: 'Reference blueprint loaded · Honda Activa 6G inspection map',
      noticeCopy:
        'Model-specific educational inspection reference for Honda Activa 6G (CVT transmission, belt drive, fuel injection, CBS braking). No live OBD-II or sensor telemetry is connected.',
      observations: {
        engine: {
          title: 'Fan-Cooled Engine & Oil Sump',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '55%', left: '38%' },
          partIds: ['spark-plug', 'engine-oil', 'cooling-fan', 'valves-tappets', 'cylinder-block'],
          description: '109.5cc 4-stroke ESP engine, forced cooling shroud, and dry-clutch scooter oil.',
          detail:
            `Check oil level on the center stand with the engine cool using ${specs.oilType || '10W-30 MB'} and check plug gap (${specs.sparkPlugGap || '0.8 mm'}).`,
          metrics: [
            ['Oil grade', specs.oilType || '10W-30 MB (Scooter Spec)', 'Catalogue spec'],
            ['Sump capacity', specs.oilCapacity || '0.8 Litres', 'Catalogue spec'],
            ['Spark plug gap', specs.sparkPlugGap || '0.8 mm', 'Catalogue spec'],
          ],
        },
        transmission: {
          title: 'CVT Transmission & Variator',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '62%', left: '31%' },
          partIds: ['variator-rollers', 'centrifugal-clutch', 'clutch-bell', 'final-gearbox'],
          description: 'Variator weights, centrifugal dry clutch shoes, clutch bell, and reduction gearbox.',
          detail:
            'Inspect variator roller weights for flat spots and check centrifugal clutch pads for glazing if acceleration shutters from standstill.',
          metrics: [
            ['Transmission', 'Automatic CVT variator', 'Architecture'],
            ['Clutch type', 'Centrifugal dry clutch', 'Architecture'],
            ['Gear oil', 'Inspect final-drive gearcase', 'Manual check'],
          ],
        },
        chain: {
          title: 'Dry CVT V-Belt Drive',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '68%', left: '22%' },
          partIds: ['v-belt', 'final-gearbox'],
          description: 'Reinforced rubber V-belt transmitting torque inside a sealed air-cooled CVT duct.',
          detail:
            'Inspect V-belt ribs for cracks, fraying, or belt-width wear. Scooters use an enclosed dry V-belt rather than an open drive chain.',
          metrics: [
            ['Drive mechanism', 'Dry CVT V-Belt (No chain)', 'Architecture'],
            ['Inspection focus', 'Sidewall cracks & belt width', 'Manual check'],
            ['Dust filter', 'Keep CVT cooling duct clean', 'Maintenance tip'],
          ],
        },
        brakes: {
          title: 'Combi-Brake System (CBS)',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '53%', left: '75%' },
          partIds: ['front-drum-brake', 'rear-drum-brake', 'cbs-equalizer', 'rear-brake-cable', 'front-wheel', 'rear-wheel'],
          description: 'Interconnected front/rear drum brake equalizer and cold tire pressure targets.',
          detail:
            'Verify CBS equalizer action so the left lever engages both rear and front drum brakes smoothly.',
          metrics: [
            ['Front tire', specs.tirePressureFront || '22 psi', 'Catalogue spec'],
            ['Rear tire', specs.tirePressureRear || '29 psi (Solo) / 36 psi (Pillion)', 'Catalogue spec'],
            ['Brake balance', 'Inspect CBS equalizer link', 'Manual check'],
          ],
        },
        fuel: {
          title: 'PGM-Fi Fuel Injection & Air Box',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '42%', left: '44%' },
          partIds: ['throttle-body', 'fuel-pump', 'air-filter', 'fuel-tank'],
          description: 'Electronic throttle body injectors, in-tank fuel pump, and paper air filter element.',
          detail:
            'Avoid riding with very low fuel to protect the submerged fuel pump and clean/replace the viscous air filter at scheduled intervals.',
          metrics: [
            ['Fuel delivery', 'Closed-loop PGM-Fi', 'Architecture'],
            ['Air filtration', 'Viscous paper filter box', 'Maintenance check'],
            ['Sensor link', 'Offline (no OBD hardware)', 'Frontend state'],
          ],
        },
        controls: {
          title: 'ACG Starter & Electrical System',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '24%', left: '61%' },
          partIds: ['acg-starter', 'battery', 'ecu-module', 'regulator-rectifier', 'wiring-harness', 'led-headlight'],
          description: 'Silent brushless ACG starter-alternator, side-stand inhibitor switch, and 12V battery.',
          detail:
            'Confirm side-stand cutoff switch function, clean battery terminals, and smooth dual throttle cable return.',
          metrics: [
            ['Starter type', 'Silent brushless ACG', 'Architecture'],
            ['Interlock', 'Side-stand engine cutoff', 'Safety check'],
            ['Battery check', 'Manual voltmeter check', 'Manual check'],
          ],
        },
      },
      subsystems: [
        {
          id: 'powertrain',
          title: 'Engine & Forced Cooling',
          description: '109.5cc fan-cooled single, 10W-30 MB oil sump, and under-seat spark plug.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'wrench',
          observation: 'engine',
        },
        {
          id: 'transmission',
          title: 'CVT Transmission',
          description: 'Variator rollers, centrifugal dry clutch shoes, and clutch bell.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'settings',
          observation: 'transmission',
        },
        {
          id: 'drive',
          title: 'Belt Drive',
          description: 'Dry CVT V-belt inspection for edge cracks, glazing, and belt dust.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'link',
          observation: 'chain',
        },
        {
          id: 'brakes',
          title: 'Braking System (CBS)',
          description: 'Front/rear drum shoes, CBS equalizer, cables, and cold tire pressures.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'disc',
          observation: 'brakes',
        },
        {
          id: 'fuel',
          title: 'Fuel Injection System',
          description: 'PGM-Fi throttle body, fuel pump feed, and air filter housing.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'fuel',
          observation: 'fuel',
        },
        {
          id: 'electrical',
          title: 'Electrical System & ACG',
          description: 'Silent ACG starter, ECU relays, battery terminals, and safety cutoff.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'battery',
          observation: 'controls',
        },
      ],
    };
  }

  if (vehicleId === 'continental-gt-650') {
    return {
      isSupported: true,
      chassisType: 'Twin-Downtube Cradle Frame (650 Twin)',
      coolingType: '648cc Parallel-Twin Air/Oil-Cooled (270° Crank)',
      driveType: 'Sealed Drive Chain & Twin Exhaust',
      defaultNotice: 'Reference blueprint loaded · Continental GT 650 inspection map',
      noticeCopy:
        'Model-specific educational inspection reference for Royal Enfield Continental GT 650 (parallel-twin engine, clutch & 6-speed gearbox, chain drive, dual-channel ABS, fuel injection). No live ECU link is connected.',
      observations: {
        engine: {
          title: 'Parallel-Twin Engine & Oil Cooler',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '48%', left: '42%' },
          partIds: ['spark-plug', 'engine-oil', 'oil-cooler', 'cylinder-block', 'valves-tappets'],
          description: '648cc 270° parallel-twin cylinders, twin NGK plugs, 3.1L 10W-50 sump, and oil cooler.',
          detail:
            `Hold bike upright after brief warmup to read the oil sight glass (${specs.oilType || '10W-50 Synthetic'}), check cooler fins, and verify twin plug gaps (${specs.sparkPlugGap || '0.7 - 0.8 mm'}) only when cold.`,
          metrics: [
            ['Oil grade', specs.oilType || '10W-50 Fully Synthetic (JASO MA2)', 'Catalogue spec'],
            ['Sump capacity', specs.oilCapacity || '3.1 Litres', 'Catalogue spec'],
            ['Spark gap (x2)', specs.sparkPlugGap || '0.7 - 0.8 mm (NGK CR8E)', 'Catalogue spec'],
          ],
        },
        transmission: {
          title: 'Slip-Assist Clutch & 6-Speed Gearbox',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '57%', left: '36%' },
          partIds: ['clutch-assembly', 'gearbox', 'clutch-cable'],
          description: 'Wet multi-plate assist-and-slipper clutch and 6-speed constant-mesh transmission.',
          detail:
            'Confirm 2–3 mm lever free-play at the perch and smooth neutral selection without clutch drag.',
          metrics: [
            ['Clutch architecture', 'Slip-and-assist wet multi-plate', 'Architecture'],
            ['Gearbox', '6-speed constant mesh', 'Architecture'],
            ['Cable free-play', 'Manual lever adjustment check', 'Manual check'],
          ],
        },
        chain: {
          title: 'Final Drive Chain & Sprockets',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '66%', left: '24%' },
          partIds: ['chain', 'swingarm'],
          description: 'High-torque sealed drive chain, rear sprocket carrier, and swingarm alignment marks.',
          detail:
            'Inspect chain slack, tight spots, and sprocket tooth hooking on a paddock stand; confirm left/right adjuster symmetry.',
          metrics: [
            ['Drive type', 'Open sealed O-ring chain', 'Architecture'],
            ['Chain slack', 'Manual paddock-stand check', 'Manual check'],
            ['Alignment', 'Verify left/right swingarm marks', 'Manual check'],
          ],
        },
        brakes: {
          title: 'Braking System (Dual-Channel ABS)',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '56%', left: '16%' },
          partIds: ['front-brake-disc', 'rear-brake-disc', 'brake-pads', 'front-tyre', 'rear-tyre'],
          description: 'Hydraulic disc calipers with dual-channel ABS tone rings and fluid reservoirs.',
          detail:
            'Inspect brake fluid clarity, pad thickness, clean ABS tone rings, and cold tire pressures.',
          metrics: [
            ['Front tire', specs.tirePressureFront || '32 psi', 'Catalogue spec'],
            ['Rear tire', specs.tirePressureRear || '36 psi (Solo) / 39 psi (Pillion)', 'Catalogue spec'],
            ['Hydraulic check', 'Pad wear & fluid clarity', 'Manual check'],
          ],
        },
        fuel: {
          title: 'Dual-Throttle Fuel Injection',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '34%', left: '34%' },
          partIds: ['throttle-body', 'fuel-pump', 'air-filter', 'fuel-tank'],
          description: 'Dual closed-loop EFI throttle bodies feeding twin cylinders.',
          detail:
            'Listen for brief fuel-pump prime on key-on, confirm air-filter service state, and inspect dual throttle cable free-play.',
          metrics: [
            ['Fuel delivery', 'Dual closed-loop EFI', 'Architecture'],
            ['Intake check', 'Air filter & throttle sync', 'Manual check'],
            ['Telemetry link', 'Offline (no OBD hardware)', 'Frontend state'],
          ],
        },
        controls: {
          title: 'Electrical System, Clip-Ons & Twin Pod',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '26%', left: '51%' },
          partIds: ['battery', 'stator-magneto', 'regulator-rectifier', 'starter-motor', 'ignition-coil', 'ecu-module', 'wiring-harness'],
          description: 'Charging stator, regulator/rectifier, EFI relays, battery terminals, and clip-on switchgear.',
          detail:
            'Confirm smooth cable routing at full steering lock and inspect battery terminals and relays behind side covers.',
          metrics: [
            ['Clip-on clearance', 'Check full steering lock', 'Safety check'],
            ['Battery & relays', 'Manual terminal voltage check', 'Manual check'],
            ['Harness check', 'Inspect headstock cable flex', 'Manual check'],
          ],
        },
      },
      subsystems: [
        {
          id: 'powertrain',
          title: 'Parallel-Twin Engine',
          description: '648cc air/oil-cooled twin, external oil cooler, 3.1L 10W-50 sump, dual plugs.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'wrench',
          observation: 'engine',
        },
        {
          id: 'transmission',
          title: 'Clutch and Gearbox',
          description: 'Slip-assist multi-plate clutch, cable adjustment, and 6-speed gearbox.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'settings',
          observation: 'transmission',
        },
        {
          id: 'drive',
          title: 'Chain Drive',
          description: 'Sealed drive chain tension, O-ring lube state, and rear sprocket teeth.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'link',
          observation: 'chain',
        },
        {
          id: 'brakes',
          title: 'Braking System',
          description: 'Hydraulic front/rear disc calipers, ABS rings, fluid level, and cold tire PSI.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'disc',
          observation: 'brakes',
        },
        {
          id: 'fuel',
          title: 'Fuel Injection',
          description: 'Dual EFI throttle bodies, fuel pump prime, and intake air filter.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'fuel',
          observation: 'fuel',
        },
        {
          id: 'electrical',
          title: 'Electrical System',
          description: 'Charging stator, ECU harness, relays, battery, and clip-on switchgear.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'battery',
          observation: 'controls',
        },
      ],
    };
  }

  if (vehicleId === 'classic350' || vehicleId === 'hunter-350') {
    const isHunter = vehicleId === 'hunter-350';
    return {
      isSupported: true,
      chassisType: isHunter
        ? 'Twin Downtube Spine Frame (17" Roadster)'
        : 'Twin Downtube Spine Frame (Classic 350)',
      coolingType: '349cc J-Series Single Cylinder (Air-Oil Cooled)',
      driveType: 'Sealed O-Ring Drive Chain',
      defaultNotice: `Reference blueprint loaded · ${vehicle.name} inspection map`,
      noticeCopy: `Model-specific educational inspection reference for ${vehicle.name} (J-series 349cc engine, clutch & 5-speed gearbox, chain drive, fuel injection, ABS brakes). No live hardware telemetry is connected.`,
      observations: {
        engine: {
          title: 'J-Series Engine & 15W-50 Sight Glass',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '48%', left: '42%' },
          partIds: ['spark-plug', 'engine-oil', 'cylinder-block', 'valves-tappets', 'camshaft-timing'],
          description: '349cc J-Series air-oil cooled single with counterbalancer, sight glass, and cartridge filter.',
          detail:
            `Park upright to verify ${specs.oilType || '15W-50 Semi-Synthetic'} oil sight glass and inspect spark plug (${specs.sparkPlugGap || '0.8 mm'}) only when dead-cold.`,
          metrics: [
            ['Oil grade', specs.oilType || '15W-50 Semi-Synthetic', 'Catalogue spec'],
            ['Sump capacity', specs.oilCapacity || '1.9 Litres', 'Catalogue spec'],
            ['Spark plug gap', specs.sparkPlugGap || '0.8 mm', 'Catalogue spec'],
          ],
        },
        transmission: {
          title: 'Wet Clutch & 5-Speed Gearbox',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '57%', left: '36%' },
          partIds: ['clutch-assembly', 'gearbox', 'clutch-cable'],
          description: 'Wet multi-plate clutch, cable adjuster, and 5-speed J-Series transmission.',
          detail:
            'Verify smooth clutch engagement point and 2–3 mm lever free-play to avoid hard shifts at traffic lights.',
          metrics: [
            ['Clutch type', 'Wet multi-plate', 'Architecture'],
            ['Gearbox', '5-speed constant mesh', 'Architecture'],
            ['Cable play', 'Manual lever check', 'Manual check'],
          ],
        },
        chain: {
          title: 'Open O-Ring Chain Drive',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '65%', left: '25%' },
          partIds: ['chain', 'cush-drive', 'swingarm'],
          description: 'Open sealed O-ring drive chain with twin axle adjusters and sprocket carrier.',
          detail:
            'Inspect vertical chain slack at lower mid-run upright and lubricate with O-ring safe chain lube.',
          metrics: [
            ['Reference slack', isHunter ? '25 - 30 mm spec' : 'Verify in owner manual', 'Catalogue check'],
            ['Lube guidance', 'O-ring safe spray', 'Maintenance tip'],
            ['Cush rubbers', 'Check sprocket backlash', 'Manual check'],
          ],
        },
        brakes: {
          title: isHunter ? 'ABS Disc Brakes & 17" Alloys' : 'ABS Brakes & Wheel Hardware',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '56%', left: '16%' },
          partIds: ['front-brake-disc', 'rear-brake-disc', 'brake-pads', 'front-tyre', 'rear-tyre'],
          description: isHunter
            ? 'Hydraulic brake calipers, ABS rings, and tubeless 17-inch cast alloy wheels.'
            : 'Hydraulic brake calipers, ABS sensors, and classic spoked/tube wheel hardware.',
          detail:
            'Inspect brake fluid reservoir window, pad thickness, and cold tire pressures prior to highway rides.',
          metrics: [
            ['Front tire', specs.tirePressureFront || (isHunter ? '29 psi' : '22 psi'), 'Catalogue spec'],
            ['Rear tire', specs.tirePressureRear || (isHunter ? '32 psi (Solo) / 36 psi (Pillion)' : '32 psi'), 'Catalogue spec'],
            ['Hardware', isHunter ? '17" alloy & ABS rings' : 'Spokes, rim & ABS check', 'Manual check'],
          ],
        },
        fuel: {
          title: 'Closed-Loop Fuel Injection & Air Box',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '34%', left: '34%' },
          partIds: ['throttle-body', 'fuel-pump', 'air-filter', 'fuel-tank'],
          description: 'Single-cylinder closed-loop EFI throttle body, fuel pump, and paper intake filter.',
          detail:
            'Ensure fresh fuel, listen for brief fuel-pump prime on key-on, and inspect air filter condition in dusty environments.',
          metrics: [
            ['Fuel system', 'Closed-loop EFI', 'Architecture'],
            ['Air box', 'Dry/pleated intake element', 'Manual check'],
            ['Telemetry link', 'Offline (no OBD hardware)', 'Frontend state'],
          ],
        },
        controls: {
          title: 'Electrical System & Side-Panel Fuses',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '27%', left: '50%' },
          partIds: ['battery', 'ecu-module', 'stator-magneto', 'regulator-rectifier', 'starter-motor', 'wiring-harness', 'switchgear-throttle'],
          description: 'Side-panel fuses, 12V battery, EFI sensor harness, and rotary switchgear.',
          detail:
            'Inspect battery terminals, spare fuses behind the side cover, and confirm smooth throttle cable return.',
          metrics: [
            ['Battery & fuses', 'Side-panel inspection', 'Manual check'],
            ['Charging system', 'Stator & reg/rec manual check', 'Manual check'],
            ['Switchgear', 'Check rotary controls & pass beam', 'Manual check'],
          ],
        },
      },
      subsystems: [
        {
          id: 'powertrain',
          title: 'J-Series Engine',
          description: '349cc air-oil cooled single cylinder, 15W-50 sight glass, and spark plug.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'wrench',
          observation: 'engine',
        },
        {
          id: 'transmission',
          title: 'Clutch and Gearbox',
          description: 'Wet multi-plate clutch, lever free-play, and 5-speed transmission.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'settings',
          observation: 'transmission',
        },
        {
          id: 'drive',
          title: 'Chain Drive',
          description: 'Sealed O-ring chain tension check, lubrication, and rear sprocket teeth.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'link',
          observation: 'chain',
        },
        {
          id: 'brakes',
          title: 'Braking System',
          description: 'Calipers, fluid level, ABS tone rings, and cold tire PSI targets.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'disc',
          observation: 'brakes',
        },
        {
          id: 'fuel',
          title: 'Fuel Injection',
          description: 'EFI throttle body, submerged fuel pump, and air intake filter.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'fuel',
          observation: 'fuel',
        },
        {
          id: 'electrical',
          title: 'Electrical System',
          description: 'ECU harness, side-panel fuses, charging output, and rotary controls.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'battery',
          observation: 'controls',
        },
      ],
    };
  }

  if (vehicleId === 'pulsar') {
    return {
      isSupported: true,
      chassisType: 'Double Cradle Frame (150 DTS-i)',
      coolingType: '149.5cc DTS-i Twin-Spark Air-Cooled',
      driveType: 'Open Roller / O-Ring Drive Chain',
      defaultNotice: 'Reference blueprint loaded · Bajaj Pulsar 150 DTS-i inspection map',
      noticeCopy:
        'Model-specific educational inspection reference for Bajaj Pulsar 150 (twin-spark engine, clutch & 5-speed gearbox, open chain drive, front disc / rear drum brakes, carb/FI intake). No live hardware telemetry is connected.',
      observations: {
        engine: {
          title: 'Twin-Spark Engine & 20W-50 Sump',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '44%', left: '39%' },
          partIds: ['spark-plug', 'engine-oil', 'oil-filter', 'cylinder-block', 'valves-tappets'],
          description: '149.5cc DTS-i dual spark cylinder head and shared 20W-50 MA2 lubrication sump.',
          detail:
            `Check BOTH left & right spark plugs (${specs.sparkPlugGap || '0.7 - 0.8 mm'}) cold, and verify ${specs.oilType || '20W-50 MA2'} oil level upright in the sight glass.`,
          metrics: [
            ['Oil grade', specs.oilType || '20W-50 MA2', 'Catalogue spec'],
            ['Sump capacity', specs.oilCapacity || '1.15 Litres', 'Catalogue spec'],
            ['Ignition layout', `DTS-i Dual Plug (${specs.sparkPlugGap || '0.7 - 0.8 mm'})`, 'Catalogue spec'],
          ],
        },
        transmission: {
          title: 'Clutch & 5-Speed Gearbox',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '57%', left: '36%' },
          partIds: ['clutch-assembly', 'gearbox', 'clutch-cable'],
          description: 'Wet multi-plate manual clutch sharing engine sump oil and 5-speed gearbox.',
          detail:
            'Inspect clutch cable routing and lever free-play to prevent clutch slip or false neutrals.',
          metrics: [
            ['Clutch type', 'Wet multi-plate manual', 'Architecture'],
            ['Gearbox', '5-speed return shift', 'Architecture'],
            ['Cable play', 'Manual lever check', 'Manual check'],
          ],
        },
        chain: {
          title: 'Open Drive Chain & Sprocket Kit',
          status: 'Review soon',
          tone: 'warning',
          position: { top: '65%', left: '26%' },
          partIds: ['chain', 'cush-drive', 'swingarm'],
          description: 'Exposed rear drive chain, chain slider pad, and rear sprocket carrier.',
          detail:
            'Clean exposed chain with chain cleaner and lubricate every 500 km to prevent tight spots and sprocket wear.',
          metrics: [
            ['Drive style', 'Open final drive chain', 'Architecture'],
            ['Chain slack', 'Manual check required', 'Manual check'],
            ['Care note', 'Open chain collects road grit', 'Maintenance tip'],
          ],
        },
        brakes: {
          title: 'Braking System & Tubeless Tires',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '54%', left: '16%' },
          partIds: ['front-brake-disc', 'brake-pads', 'rear-brake-drum', 'abs-wheel-sensor', 'front-wheel', 'rear-wheel'],
          description: 'Front hydraulic disc caliper, rear drum linkage, and tubeless tire pressures.',
          detail:
            'Inspect front master cylinder window, pad thickness, rear brake rod play, and cold tire PSI.',
          metrics: [
            ['Front tire', specs.tirePressureFront || '28 psi', 'Catalogue spec'],
            ['Rear tire', specs.tirePressureRear || '32 psi (Solo) / 38 psi (Pillion)', 'Catalogue spec'],
            ['Brake check', 'Front pads & rear wear arrow', 'Manual check'],
          ],
        },
        fuel: {
          title: 'Fuel & Intake System (Carb / FI)',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '34%', left: '34%' },
          partIds: ['carburetor-fi', 'air-filter', 'fuel-cock', 'fuel-tank'],
          description: 'Intake fuel-air metering assembly (variant-dependent carb or FI), fuel tap, and foam air filter.',
          detail:
            'Clean or oil/replace the air-box filter element regularly and inspect fuel hoses for hardening or weeping.',
          metrics: [
            ['Intake metering', 'Carburetor / FI (year dependent)', 'Architecture'],
            ['Air box', 'Side-panel foam/paper filter', 'Manual check'],
            ['Telemetry link', 'Offline (no OBD hardware)', 'Frontend state'],
          ],
        },
        controls: {
          title: 'Electrical System & Clip-On Controls',
          status: 'Reference OK',
          tone: 'success',
          position: { top: '28%', left: '49%' },
          partIds: ['battery', 'stator-magneto', 'regulator-rectifier', 'starter-motor', 'ignition-coil', 'cdi-bcu', 'wiring-harness', 'switchgear-throttle'],
          description: 'Backlit handlebar switches, dual ignition coils, CDI/BCU, and 12V battery charging.',
          detail:
            'Verify clean starter relay clicks, charging health across the 12V battery, and smooth throttle return.',
          metrics: [
            ['Starter backup', 'Electric & kick starter', 'Architecture'],
            ['Battery', 'Manual 12V terminal check', 'Manual check'],
            ['Switchgear', 'Backlit controls check', 'Manual check'],
          ],
        },
      },
      subsystems: [
        {
          id: 'powertrain',
          title: 'Engine (149.5cc DTS-i)',
          description: 'Twin-spark cylinder head, 20W-50 MA2 sump, and mesh/paper oil filtration.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'wrench',
          observation: 'engine',
        },
        {
          id: 'transmission',
          title: 'Clutch and Gearbox',
          description: 'Wet multi-plate clutch, cable adjustment, and 5-speed transmission.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'settings',
          observation: 'transmission',
        },
        {
          id: 'drive',
          title: 'Chain Drive',
          description: 'Open chain slack, cleaning, lube condition, and sprocket teeth.',
          status: 'Review soon',
          tone: 'warning',
          iconKey: 'link',
          observation: 'chain',
        },
        {
          id: 'brakes',
          title: 'Braking System',
          description: 'Front disc caliper, rear drum rod play, and cold tire pressures.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'disc',
          observation: 'brakes',
        },
        {
          id: 'fuel',
          title: 'Fuel System',
          description: 'Carb/FI intake metering, fuel cock/line, and air filter maintenance.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'fuel',
          observation: 'fuel',
        },
        {
          id: 'electrical',
          title: 'Electrical System',
          description: '12V battery terminals, starter relay, dual ignition coils, and backlit switches.',
          status: 'Reference OK',
          tone: 'success',
          iconKey: 'battery',
          observation: 'controls',
        },
      ],
    };
  }

  // Hero Splendor Plus (Diamond tubular frame, enclosed chain)
  return {
    isSupported: true,
    chassisType: 'Tubular Double Cradle Commuter Frame',
    coolingType: '97.2cc Air-Cooled 4-Stroke Single',
    driveType: 'Enclosed Chain Guard Final Drive',
    defaultNotice: 'Reference blueprint loaded · Hero Splendor Plus inspection map',
    noticeCopy:
      'Model-specific educational inspection reference for Hero Splendor Plus (97.2cc sloper engine, clutch & 4-speed gearbox, enclosed chain drive, drum brakes, fuel/carb intake). No live hardware telemetry is connected.',
    observations: {
      engine: {
        title: 'Air-Cooled Sloper Engine & Sump Oil',
        status: 'Review soon',
        tone: 'warning',
        position: { top: '44%', left: '39%' },
        partIds: ['spark-plug', 'engine-oil', 'cylinder-block', 'valves-tappets', 'piston-rings'],
        description: '97.2cc sloper cylinder head, spark plug, and shared 10W-30 MA2 wet-clutch oil sump.',
        detail:
          `Check dipstick level upright with engine cool using ${specs.oilType || '10W-30 MA2'}, and verify plug gap (${specs.sparkPlugGap || '0.7 mm'}) cold.`,
        metrics: [
          ['Oil grade', specs.oilType || '10W-30 MA2', 'Catalogue spec'],
          ['Sump capacity', specs.oilCapacity || '0.9 Litres', 'Catalogue spec'],
          ['Spark plug gap', specs.sparkPlugGap || '0.7 mm', 'Catalogue spec'],
        ],
      },
      transmission: {
        title: 'Clutch and 4-Speed Gearbox',
        status: 'Reference OK',
        tone: 'success',
        position: { top: '57%', left: '36%' },
        partIds: ['clutch-assembly', 'gearbox', 'clutch-cable'],
        description: 'Wet multi-plate clutch sharing sump oil and 4-speed heel-and-toe commuter gearbox.',
        detail:
          'Check clutch cable free-play at the lever and adjust if gear shifting feels notchy or clutch slips under load.',
        metrics: [
          ['Clutch type', 'Wet multi-plate', 'Architecture'],
          ['Gearbox', '4-speed constant mesh', 'Architecture'],
          ['Cable check', 'Manual lever free-play', 'Manual check'],
        ],
      },
      chain: {
        title: 'Chain Drive & Enclosed Guard',
        status: 'Review soon',
        tone: 'warning',
        position: { top: '65%', left: '26%' },
        partIds: ['chain', 'cush-drive', 'swingarm'],
        description: 'Final drive chain shielded inside the enclosed metal chain case.',
        detail:
          'Pop the rubber inspection cap on the chain case to verify 25–30 mm slack manually and align left/right axle nuts evenly.',
        metrics: [
          ['Chain slack', 'Manual check via port (25–30 mm)', 'Manual check'],
          ['Guard housing', 'Enclosed metal chain case', 'Architecture'],
          ['Sprockets', 'Inspect tooth hooking at service', 'Manual check'],
        ],
      },
      brakes: {
        title: 'Braking System (Drum / IBS) & Tires',
        status: 'Reference OK',
        tone: 'success',
        position: { top: '54%', left: '16%' },
        partIds: ['front-brake-disc', 'rear-brake-drum', 'brake-cable-rod', 'front-tyre', 'rear-tyre'],
        description: 'Mechanical drum shoes (or front disc option), backing-plate wear arrows, and tire PSI.',
        detail:
          'Check brake pedal travel, backing-plate wear indicator arrows, and cold tire pressures.',
        metrics: [
          ['Front tire', specs.tirePressureFront || '25 psi', 'Catalogue spec'],
          ['Rear tire', specs.tirePressureRear || '32 psi (Solo) / 36 psi (Pillion)', 'Catalogue spec'],
          ['Shoe check', 'Inspect backing-plate arrow', 'Manual check'],
        ],
      },
      fuel: {
        title: 'Fuel System & Air Filter',
        status: 'Reference OK',
        tone: 'success',
        position: { top: '34%', left: '34%' },
        partIds: ['carburetor', 'fuel-cock', 'air-filter', 'fuel-tank'],
        description: 'Slide carburetor / commuter intake, reserve fuel petcock, and viscous air filter.',
        detail:
          'Inspect fuel petcock hoses for cracks, clean the carburetor bowl or air filter element periodically for crisp cold starts.',
        metrics: [
          ['Intake metering', 'Carburetor / i3S fuel delivery', 'Architecture'],
          ['Fuel petcock', 'ON / OFF / RESERVE check', 'Manual check'],
          ['Air box', 'Check pleated/foam intake element', 'Manual check'],
        ],
      },
      controls: {
        title: 'Electrical System & Controls',
        status: 'Reference OK',
        tone: 'success',
        position: { top: '28%', left: '49%' },
        partIds: ['battery', 'stator-magneto', 'regulator-rectifier', 'starter-motor', 'ignition-coil', 'cdi-unit', 'wiring-harness', 'switchgear-throttle'],
        description: '12V battery, CDI ignition, stator/charging circuit, and handlebar controls.',
        detail:
          'Confirm crisp throttle snap-back without binding, turn signals/horn clarity, and healthy 12V battery terminals.',
        metrics: [
          ['Battery', 'Manual 12V charge check', 'Manual check'],
          ['Cables', 'Manual clutch & throttle play', 'Manual check'],
          ['Switchgear', 'Indicators, pass & horn check', 'Manual check'],
        ],
      },
    },
    subsystems: [
      {
        id: 'powertrain',
        title: 'Engine',
        description: '97.2cc sloper single cylinder, 10W-30 MA2 dipstick sump, and spark plug.',
        status: 'Review soon',
        tone: 'warning',
        iconKey: 'wrench',
        observation: 'engine',
      },
      {
        id: 'transmission',
        title: 'Clutch and Gearbox',
        description: 'Wet multi-plate clutch, cable free-play, and 4-speed gearbox.',
        status: 'Reference OK',
        tone: 'success',
        iconKey: 'settings',
        observation: 'transmission',
      },
      {
        id: 'drive',
        title: 'Chain Drive',
        description: 'Enclosed drive chain slack via inspection cap and sprocket condition.',
        status: 'Review soon',
        tone: 'warning',
        iconKey: 'link',
        observation: 'chain',
      },
      {
        id: 'brakes',
        title: 'Braking System',
        description: 'Drum shoe wear arrows, linkage return spring, and cold tire PSI.',
        status: 'Reference OK',
        tone: 'success',
        iconKey: 'disc',
        observation: 'brakes',
      },
      {
        id: 'fuel',
        title: 'Fuel System',
        description: 'Carburetor / intake air filter, reserve fuel tap, and fuel hose inspection.',
        status: 'Reference OK',
        tone: 'success',
        iconKey: 'fuel',
        observation: 'fuel',
      },
      {
        id: 'electrical',
        title: 'Electrical System',
        description: '12V battery charge, CDI/stator circuit, and lighting controls.',
        status: 'Reference OK',
        tone: 'success',
        iconKey: 'battery',
        observation: 'controls',
      },
    ],
  };
}

/**
 * Deterministic visual scan report summary built strictly from the vehicle's
 * catalogue subsystems and parts (zero randomness, zero fabricated health scores).
 */
export function buildDeterministicScanReport(diagConfig, vehicle) {
  const parts = Array.isArray(vehicle?.parts) ? vehicle.parts : [];
  const subsystems = Array.isArray(diagConfig?.subsystems) ? diagConfig.subsystems : [];
  const explored = subsystems.map((sub) => {
    const obs = diagConfig.observations?.[sub.observation] || {};
    const { components, inspectionPoints } = resolveSubsystemCatalogueData(obs.partIds, parts);
    return {
      id: sub.id,
      title: sub.title,
      observationKey: sub.observation,
      status: sub.status,
      tone: sub.tone,
      components: components.slice(0, 3),
      inspectionPoint: inspectionPoints[0] || obs.detail || sub.description,
    };
  });

  const attentionAreas = explored.filter((item) => item.tone === 'warning');
  const firstInspectable = explored.find((item) => item.components.length > 0)?.components[0] || null;

  return {
    vehicleId: vehicle?.id || null,
    vehicleName: vehicle?.name || 'Selected vehicle',
    isSupported: Boolean(diagConfig?.isSupported),
    mode: 'Visual Inspection Simulation (No live hardware telemetry)',
    subsystemCount: explored.length,
    explored,
    attentionAreas,
    primaryComponent: firstInspectable,
  };
}

/**
 * Educational acoustic sound categories & deterministic catalogue part resolution.
 */
export function getAcousticPatternsForVehicle(vehicle) {
  const isScooter = vehicle?.id === 'activa' || vehicle?.type?.toLowerCase() === 'scooter';
  return {
    tappet: {
      id: 'tappet',
      label: 'Metallic tapping',
      note: '~1.8–3.0 kHz tick',
      bandLabel: 'High-frequency cyclic tick (demo range ~2,450 Hz)',
      possibleArea: 'Valve train, rocker arms, or upper cylinder head components',
      severity: 'Routine check area',
      severityClass: 'ui-tag-warning',
      description:
        'A light rhythmic metallic tapping in this band is commonly explored around valve clearances or top-end hardware, though injector ticks or exhaust heat shields can sound similar.',
      checks: [
        'Listen on a cool engine vs warm idle to note whether ticking fades after oil circulation.',
        'Check engine oil level first, as low oil volume increases top-end mechanical clatter.',
        'Measure valve tappet clearance strictly against the manufacturer manual when cold.',
      ],
      partIds: ['valves-tappets', 'camshaft-timing', 'spark-plug', 'engine-oil'],
      diagnosePrompt: `I hear a rhythmic metallic tapping noise around the cylinder head of my ${vehicle?.name || 'vehicle'}. What inspection questions apply?`,
      demoBars: [18, 22, 26, 24, 30, 34, 42, 36, 48, 56, 44, 52, 68, 76, 60, 48, 72, 84, 92, 86, 78, 94, 88, 72, 80, 66, 54, 62, 48, 38, 30, 24],
    },
    chain: {
      id: 'chain',
      label: isScooter ? 'Drive / CVT rattling' : 'Chain rattling',
      note: '~700–1,600 Hz chatter',
      bandLabel: isScooter
        ? 'Mid-band housing slap / belt flutter (demo range ~850–1,400 Hz)'
        : 'Mid-band metallic chatter / whir (demo range ~850–1,400 Hz)',
      possibleArea: isScooter
        ? 'CVT belt, variator rollers, or centrifugal clutch bell'
        : 'Drive chain slack, lubrication, sprockets, or cam-chain tensioner',
      severity: 'Physical check suggested',
      severityClass: 'ui-tag-warning',
      description: isScooter
        ? 'Rattling or slapping inside the left rear transmission casing often prompts checking variator rollers, V-belt slap, or clutch bell wear.'
        : 'Metallic fluttering or slapping around the lower frame commonly prompts inspecting final drive chain slack, dry links, sprocket hooking, or chain guard clearance.',
      checks: isScooter
        ? [
            'Check whether rattling changes when rolling off throttle vs accelerating from standstill.',
            'Inspect CVT V-belt condition and variator roller flat spots with cover removed.',
          ]
        : [
            'Check vertical chain slack at the lower mid-run against owner manual specs.',
            'Inspect drive chain links for dry rust/kinks and check rear sprocket teeth.',
          ],
      partIds: isScooter
        ? ['v-belt', 'variator-rollers', 'clutch-bell', 'final-gearbox']
        : ['chain', 'cush-drive', 'swingarm', 'camshaft-timing'],
      diagnosePrompt: isScooter
        ? `I notice a rattling noise from the rear CVT transmission housing of my ${vehicle?.name || 'scooter'}. What should I check?`
        : `I hear a metallic chain rattling or slapping sound on my ${vehicle?.name || 'motorcycle'}. What checks should I run?`,
      demoBars: [26, 38, 46, 58, 74, 82, 88, 76, 86, 92, 84, 72, 66, 58, 52, 44, 48, 40, 34, 38, 30, 26, 24, 28, 22, 20, 18, 22, 18, 16, 14, 14],
    },
    grinding: {
      id: 'grinding',
      label: 'Grinding noise',
      note: '~400–1,200 Hz rough',
      bandLabel: 'Broad low-to-mid friction rumble (demo range ~450–1,150 Hz)',
      possibleArea: 'Wheel bearings, worn brake friction surfaces, or transmission gears',
      severity: 'Safety review area',
      severityClass: 'ui-tag-warning',
      description:
        'A coarse grinding sensation tied to wheel rotation speed vs engine RPM helps narrow down brake/wheel bearings versus primary transmission internals.',
      checks: [
        'Note whether the grinding happens only while rolling (even with engine off) vs in neutral at standstill.',
        'Visually inspect brake discs/pads or drum backing-plate wear indicators before riding.',
        'Check wheel bearing play carefully while the wheel is elevated.',
      ],
      partIds: ['wheel-bearings', 'brake-pads', 'front-brake-disc', 'rear-brake-drum', 'gearbox'],
      diagnosePrompt: `My ${vehicle?.name || 'vehicle'} has a grinding sound when rolling or shifting. Help me inspect bearings, brakes, and transmission safely.`,
      demoBars: [48, 64, 78, 86, 92, 84, 76, 70, 66, 62, 58, 52, 48, 44, 40, 38, 34, 30, 28, 26, 24, 22, 20, 20, 18, 18, 16, 16, 14, 14, 14, 12],
    },
    squealing: {
      id: 'squealing',
      label: 'Squealing',
      note: '~2.2–4.5 kHz tonal',
      bandLabel: 'Sharp high-frequency tonal squeal (demo range ~2,800–4,000 Hz)',
      possibleArea: 'Brake pads/shoes, CVT belt slip, or glazed clutch friction surfaces',
      severity: 'Friction check area',
      severityClass: 'ui-tag-warning',
      description:
        'Sustained high-pitched squealing under braking or takeoff typically prompts checking glazed pads, dust buildup in drums, or belt/clutch glazing.',
      checks: [
        'Confirm whether squealing occurs strictly when applying front or rear brake levers.',
        isScooter
          ? 'Inspect V-belt glazing or clutch shoe dust inside the CVT housing.'
          : 'Inspect brake pad thickness and rotor surface scoring; avoid touching hot discs.',
      ],
      partIds: isScooter
        ? ['v-belt', 'centrifugal-clutch', 'front-drum-brake', 'rear-drum-brake']
        : ['brake-pads', 'front-brake-disc', 'rear-brake-drum', 'clutch-assembly'],
      diagnosePrompt: `My ${vehicle?.name || 'vehicle'} makes a high-pitched squealing sound. How do I safely check brakes, belt, or friction parts?`,
      demoBars: [14, 16, 18, 16, 20, 22, 24, 26, 28, 32, 30, 34, 42, 46, 52, 58, 66, 74, 82, 90, 96, 92, 88, 84, 78, 68, 58, 48, 40, 34, 28, 22],
    },
    idle: {
      id: 'idle',
      label: 'Irregular engine idle',
      note: '~150–650 Hz uneven',
      bandLabel: 'Low-band uneven combustion cadence (demo range ~250–620 Hz)',
      possibleArea: 'Fuel metering, spark ignition, or air-intake circuit',
      severity: 'Inspection area',
      severityClass: 'ui-tag-success',
      description:
        'Hunting RPM, stumbling pulses, or stalling at idle frequently point owners to check spark plug condition, air filter blockage, or fuel-air delivery.',
      checks: [
        'Verify clean air filter element and secure intake boot clamp with no vacuum air leaks.',
        'Inspect spark plug electrode gap and HT cap tightness once the engine cools.',
        'Check fuel supply cleanliness and battery terminal voltage.',
      ],
      partIds: ['spark-plug', 'air-filter', 'carburetor', 'carburetor-fi', 'throttle-body', 'battery'],
      diagnosePrompt: `My ${vehicle?.name || 'vehicle'} has an uneven or stumbling idle. Help me troubleshoot fuel, ignition, and air-intake possibilities.`,
      demoBars: [68, 84, 92, 80, 64, 52, 46, 38, 34, 30, 26, 24, 22, 20, 18, 18, 16, 16, 14, 14, 14, 14, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12],
    },
  };
}

/**
 * Classifies an uncalibrated browser FFT summary into broad frequency bands and
 * returns matching educational exploration areas without claiming fault diagnosis.
 */
export function summarizeLiveFftSpectrum(peaks, bandTotals = { low: 0, mid: 0, high: 0 }) {
  const validPeaks = Array.isArray(peaks) ? peaks : [];
  if (validPeaks.length === 0) {
    return {
      hasSignal: false,
      avgHz: 0,
      avgDb: 0,
      dominantBand: 'idle',
      bandLabel: 'Insufficient signal detected (mic quiet or too far)',
    };
  }
  const avgHz = Math.round(validPeaks.reduce((sum, p) => sum + p.hz, 0) / validPeaks.length);
  const avgDb = Math.round(validPeaks.reduce((sum, p) => sum + p.db, 0) / validPeaks.length);

  let dominantBand = 'idle';
  let bandLabel = 'Low-frequency band (< 650 Hz · combustion & exhaust bass)';
  if (avgHz >= 1800 || bandTotals.high > bandTotals.mid * 1.15) {
    dominantBand = avgHz >= 2500 ? 'squealing' : 'tappet';
    bandLabel = 'Upper-frequency band (> 1,800 Hz · ticks, harmonics, or tonal noise)';
  } else if (avgHz >= 650) {
    dominantBand = avgHz < 1050 && bandTotals.low > bandTotals.high ? 'grinding' : 'chain';
    bandLabel = 'Mid-frequency band (650–1,800 Hz · mechanical chatter or rolling rumble)';
  }

  return {
    hasSignal: true,
    avgHz,
    avgDb,
    dominantBand,
    bandLabel,
  };
}

export const ACOUSTIC_CONTEXT_FACTORS = [
  'Engine speed (RPM)',
  'Gear & vehicle load',
  'Microphone distance',
  'Ambient wind & road noise',
  'Device mic response curve',
  'Vehicle architecture (chain vs CVT)',
];
