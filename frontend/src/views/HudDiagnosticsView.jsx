import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BatteryCharging,
  CheckCircle2,
  CircleHelp,
  Cpu,
  Crosshair,
  Disc3,
  Fuel,
  Gauge,
  Link2,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react';
import {
  buildDeterministicScanReport,
  getVehicleDiagnosticsConfig,
  resolveSubsystemCatalogueData,
} from '../utils/inspectionData';
import './WorkspaceViews.css';

const SUBSYSTEM_ICONS = {
  wrench: Wrench,
  settings: Settings,
  link: Link2,
  disc: Disc3,
  fuel: Fuel,
  battery: BatteryCharging,
};

const clampPercent = (pctStr, fallback = '50%') => {
  const num = parseFloat(pctStr);
  if (!Number.isFinite(num)) return fallback;
  return `${Math.min(88, Math.max(8, num))}%`;
};

export default function HudDiagnosticsView({
  selectedVehicle,
  vehiclesList = [],
  onSelectVehicle,
  setActiveTab,
  setDiagnoseInput,
  onInspectPart,
}) {
  const vehicleId = selectedVehicle?.id ?? null;
  const diagConfig = useMemo(() => getVehicleDiagnosticsConfig(selectedVehicle), [selectedVehicle]);
  const observations = diagConfig.observations;
  const observationKeys = useMemo(() => Object.keys(observations), [observations]);
  const subsystems = diagConfig.subsystems;

  const [hotspotState, setHotspotState] = useState({ vehicleId, key: 'engine' });
  const [scanState, setScanState] = useState({
    vehicleId,
    status: 'idle', // 'idle' | 'scanning' | 'stopped' | 'complete'
    stepIndex: 0,
    progress: 0,
  });

  const scanTimerRef = useRef(null);

  const clearScanTimer = () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  };

  // Stop any running visual scan cleanly when vehicle changes or component unmounts
  useEffect(() => () => clearScanTimer(), [vehicleId]);

  const activeScanState = scanState.vehicleId === vehicleId
    ? scanState
    : { vehicleId, status: 'idle', stepIndex: 0, progress: 0 };

  const isScanning = activeScanState.status === 'scanning';
  const vehicleName = selectedVehicle?.name || 'Selected vehicle';
  const vehicleParts = useMemo(
    () => (Array.isArray(selectedVehicle?.parts) ? selectedVehicle.parts : []),
    [selectedVehicle],
  );

  // Advance visual scan deterministically through each vehicle subsystem
  useEffect(() => {
    if (!isScanning || subsystems.length === 0) return undefined;

    scanTimerRef.current = window.setTimeout(() => {
      setScanState((prev) => {
        if (prev.vehicleId !== vehicleId || prev.status !== 'scanning') return prev;
        const nextIndex = prev.stepIndex + 1;
        if (nextIndex >= subsystems.length) {
          return {
            vehicleId,
            status: 'complete',
            stepIndex: subsystems.length - 1,
            progress: 100,
          };
        }
        const pct = Math.min(95, Math.round(((nextIndex + 1) / subsystems.length) * 100));
        const obsKey = subsystems[nextIndex]?.observation;
        if (obsKey) {
          setHotspotState({ vehicleId, key: obsKey });
        }
        return {
          vehicleId,
          status: 'scanning',
          stepIndex: nextIndex,
          progress: pct,
        };
      });
    }, 360);

    return () => clearScanTimer();
  }, [isScanning, activeScanState.stepIndex, subsystems, vehicleId]);

  const requestedHotspot = hotspotState.vehicleId === vehicleId ? hotspotState.key : 'engine';
  const activeHotspot = observations[requestedHotspot] ? requestedHotspot : (observationKeys[0] || 'engine');
  const activeObservation = observations[activeHotspot];
  const activeHotspotNumber = Math.max(1, observationKeys.indexOf(activeHotspot) + 1);

  const activeCatalogue = useMemo(
    () => resolveSubsystemCatalogueData(activeObservation?.partIds, vehicleParts),
    [activeObservation?.partIds, vehicleParts],
  );

  const scanReport = useMemo(
    () => (activeScanState.status === 'complete' ? buildDeterministicScanReport(diagConfig, selectedVehicle) : null),
    [activeScanState.status, diagConfig, selectedVehicle],
  );

  const selectHotspot = (key) => {
    setHotspotState({ vehicleId, key });
  };

  const startVisualScan = () => {
    clearScanTimer();
    const firstObs = subsystems[0]?.observation || observationKeys[0] || 'engine';
    setHotspotState({ vehicleId, key: firstObs });
    setScanState({
      vehicleId,
      status: 'scanning',
      stepIndex: 0,
      progress: Math.max(15, Math.round((1 / Math.max(1, subsystems.length)) * 100)),
    });
  };

  const stopVisualScan = () => {
    clearScanTimer();
    setScanState((prev) => (
      prev.vehicleId === vehicleId
        ? { ...prev, status: 'stopped' }
        : prev
    ));
  };

  const inspectIn3D = (part, reasonText) => {
    if (!part) return;
    if (onInspectPart) {
      onInspectPart({
        vehicleId: selectedVehicle?.id,
        targetPartId: part.id,
        inspectionLevel: 'subsystem',
        reason: reasonText || `${activeObservation.title} inspection checkpoint for ${vehicleName}.`,
        relatedPartIds: activeCatalogue.components.filter((p) => p.id !== part.id).map((p) => p.id),
      });
    } else if (setActiveTab) {
      setActiveTab('learn');
    }
  };

  const askGuide = (focusTitle, focusDetail) => {
    setDiagnoseInput?.(
      `I am reviewing the ${diagConfig.chassisType} inspection reference for my ${vehicleName}. Focus area: ${focusTitle || activeObservation.title}. ${focusDetail || activeObservation.detail} Help me check related symptoms safely.`,
    );
    setActiveTab?.('diagnose');
  };

  const previewBanner = useMemo(() => {
    if (activeScanState.status === 'scanning') {
      const currentSub = subsystems[activeScanState.stepIndex];
      return `Interactive visual scan demo (${activeScanState.progress}%) · Exploring ${currentSub?.title || 'subsystem'} on ${vehicleName}…`;
    }
    if (activeScanState.status === 'stopped') {
      return `Visual scan paused at ${activeScanState.progress}% for ${vehicleName}. Restart anytime to review all ${subsystems.length} subsystems.`;
    }
    if (activeScanState.status === 'complete') {
      return diagConfig.isSupported
        ? `Visual inspection complete (${subsystems.length} subsystems explored) · Offline catalogue reference for ${vehicleName}`
        : `Visual inspection complete · Unsupported vehicle profile (${vehicleName}) — manual owner-handbook checks apply`;
    }
    return diagConfig.defaultNotice;
  }, [activeScanState.status, activeScanState.progress, activeScanState.stepIndex, subsystems, vehicleName, diagConfig.isSupported, diagConfig.defaultNotice]);

  return (
    <section className="workspace-view workspace-hud">
      <div className="workspace-page">
        <header className="workspace-hud-header">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="ui-eyebrow">HUD &amp; Visual Scanner · Offline Reference</p>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                {diagConfig.chassisType}
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300 border border-zinc-700/60">
                SIMULATED VISUAL INSPECTOR
              </span>
            </div>
            <h1 className="ui-title">Subsystem blueprint &amp; visual scanner</h1>
            <p className="ui-muted workspace-hud-lede">
              Model-adapted inspection map for <strong>{vehicleName}</strong> ({diagConfig.coolingType} · {diagConfig.driveType}).
            </p>
          </div>
          <div className="workspace-hud-header-actions">
            {!isScanning ? (
              <button
                type="button"
                className="ui-btn ui-btn-primary"
                onClick={startVisualScan}
              >
                {activeScanState.status === 'complete' || activeScanState.status === 'stopped'
                  ? <><RotateCcw aria-hidden="true" size={16} /> Restart visual scan</>
                  : <><Play aria-hidden="true" size={16} /> Start visual scan</>}
              </button>
            ) : (
              <button
                type="button"
                className="ui-btn ui-btn-danger"
                onClick={stopVisualScan}
              >
                <Square aria-hidden="true" size={15} /> Stop scan
              </button>
            )}
          </div>
        </header>

        {Array.isArray(vehiclesList) && vehiclesList.length > 1 && onSelectVehicle && (
          <div className="workspace-hud-vehicle-bar" role="group" aria-label="Select vehicle for HUD & scan inspection">
            <span className="workspace-hud-vehicle-label">Active vehicle:</span>
            <div className="workspace-hud-vehicle-pills">
              {vehiclesList.map((vehicle) => {
                const isSelected = vehicle.id === vehicleId;
                return (
                  <button
                    type="button"
                    key={vehicle.id}
                    className={`workspace-hud-vehicle-pill ${isSelected ? 'is-active' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      clearScanTimer();
                      onSelectVehicle(vehicle);
                    }}
                  >
                    {vehicle.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <section className="workspace-hud-notice" aria-label="Inspection disclaimer and scan status">
          <span className="workspace-notice-mark" aria-hidden="true"><CircleHelp size={18} /></span>
          <div className="flex-1 min-w-0">
            <strong role="status">{previewBanner}</strong>
            <p>{diagConfig.noticeCopy}</p>
            {(isScanning || activeScanState.progress > 0) && (
              <div className="workspace-hud-scan-meter" aria-label={`Visual scan progress ${activeScanState.progress}%`}>
                <div className="workspace-hud-scan-track">
                  <span style={{ width: `${activeScanState.progress}%` }} />
                </div>
                <span className="workspace-hud-scan-pct">
                  {activeScanState.progress}% ({Math.min(activeScanState.stepIndex + 1, subsystems.length)}/{subsystems.length} subsystems)
                </span>
              </div>
            )}
          </div>
        </section>

        {scanReport && (
          <section className="workspace-scan-summary ui-card" aria-labelledby="visual-scan-summary-title">
            <div className="workspace-observation-heading">
              <div>
                <p className="ui-eyebrow">Deterministic Visual Summary · Demo Simulation (No Hardware Link)</p>
                <h2 id="visual-scan-summary-title">{scanReport.vehicleName}: {scanReport.subsystemCount} Subsystems Explored</h2>
              </div>
              <span className="ui-tag ui-tag-success">
                <CheckCircle2 size={14} aria-hidden="true" /> Repeatable catalogue report
              </span>
            </div>
            <p className="ui-muted workspace-scan-summary-note">
              This visual walkthrough highlights subsystems and routine service checkpoints from {scanReport.vehicleName}&apos;s offline catalogue. It does not perform physical diagnostics or read ECU fault codes.
            </p>
            <div className="workspace-scan-summary-grid">
              {scanReport.explored.map((item) => (
                <div key={item.id} className="workspace-scan-summary-card">
                  <div className="workspace-subsystem-title-row">
                    <strong>{item.title}</strong>
                    <span className={`ui-tag ${item.tone === 'warning' ? 'ui-tag-warning' : 'ui-tag-success'}`}>
                      {item.status}
                    </span>
                  </div>
                  <p className="ui-muted">{item.inspectionPoint}</p>
                  {item.components.length > 0 && (
                    <div className="workspace-part-chips" aria-label={`${item.title} catalogue parts`}>
                      {item.components.map((comp) => (
                        <button
                          type="button"
                          key={comp.id}
                          className="workspace-part-chip"
                          onClick={() => inspectIn3D(comp, `${item.title}: ${item.inspectionPoint}`)}
                          title={`Inspect ${comp.name} in Parts Explorer & 3D CAD`}
                        >
                          <Crosshair size={12} aria-hidden="true" />
                          {comp.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="workspace-scan-summary-actions">
              {scanReport.primaryComponent && (
                <button
                  type="button"
                  className="ui-btn ui-btn-quiet"
                  onClick={() => inspectIn3D(scanReport.primaryComponent)}
                >
                  <Crosshair size={15} aria-hidden="true" /> Open {scanReport.primaryComponent.name} in Parts Explorer
                </button>
              )}
              <button
                type="button"
                className="ui-btn ui-btn-primary"
                onClick={() => askGuide(
                  `${scanReport.vehicleName} full subsystem inspection checklist`,
                  `Routine attention checkpoints: ${scanReport.attentionAreas.map((a) => a.title).join(', ') || 'General periodic check'}.`,
                )}
              >
                Continue in Service Guide <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}

        <section className="workspace-hud-report ui-card" aria-labelledby="inspection-report-title">
          <div className="workspace-section-heading">
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <h2 id="inspection-report-title">Architectural Blueprint &amp; Hotspots</h2>
              <span className="text-xs font-mono text-zinc-400 flex items-center gap-1.5">
                <Cpu size={14} className="text-[#ff1744]" aria-hidden="true" />
                {diagConfig.driveType}
              </span>
            </div>
          </div>

          <div className="workspace-hud-report-grid">
            <figure className="workspace-hud-viewport relative overflow-hidden">
              <img
                src="/hud_motorcycle_wireframe.jpg"
                alt={`Schematic wireframe blueprint for ${vehicleName}`}
                className="w-full h-full object-cover opacity-80"
                decoding="async"
              />

              {/* Technical Blueprint Vector Overlay */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-red-500/30" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <defs>
                  <pattern id="hud-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                    <path d="M 30 0 L 0 0 0 30" fill="none" stroke="rgba(255, 23, 68, 0.08)" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#hud-grid)" />
                <circle cx="50%" cy="50%" r="90" fill="none" stroke="rgba(255, 23, 68, 0.15)" strokeDasharray="4 4" />
                <line x1="20" y1="50%" x2="60" y2="50%" stroke="rgba(255, 23, 68, 0.25)" />
                <line x1="calc(100% - 60px)" y1="50%" x2="calc(100% - 20px)" y2="50%" stroke="rgba(255, 23, 68, 0.25)" />
              </svg>

              {isScanning ? <div className="workspace-scan-sweep" aria-hidden="true" /> : null}

              {Object.entries(observations).map(([key, observation], index) => (
                <button
                  type="button"
                  key={key}
                  className={`workspace-hotspot workspace-hotspot-${observation.tone} ${activeHotspot === key ? 'is-selected' : ''}`}
                  style={{
                    top: clampPercent(observation.position?.top, '48%'),
                    left: clampPercent(observation.position?.left, '42%'),
                  }}
                  onClick={() => selectHotspot(key)}
                  aria-label={`Point ${index + 1}: ${observation.title}, ${observation.status}. Show observation`}
                  aria-pressed={activeHotspot === key}
                >
                  <span className="workspace-hotspot-marker" aria-hidden="true">{index + 1}</span>
                </button>
              ))}
              <figcaption className="workspace-hud-figure-caption">
                <Gauge aria-hidden="true" size={15} /> Select a numbered hotspot ({diagConfig.chassisType}) to inspect.
              </figcaption>
            </figure>

            <aside className="workspace-hud-observation" aria-live="polite" aria-labelledby="selected-observation-title">
              <div className="workspace-observation-heading">
                <div>
                  <p className="ui-eyebrow">Hotspot · {activeHotspotNumber} of {observationKeys.length} · Manual Reference</p>
                  <h3 id="selected-observation-title">{activeObservation.title}</h3>
                </div>
                <span className={`ui-tag ${activeObservation.tone === 'warning' ? 'ui-tag-warning' : 'ui-tag-success'}`}>
                  {activeObservation.status}
                </span>
              </div>
              <p className="workspace-observation-copy">{activeObservation.description}</p>

              <div className="workspace-sample-metrics" aria-label="Vehicle reference checkpoints">
                {activeObservation.metrics.map(([label, value, sourceTag]) => (
                  <div key={label}>
                    <span>
                      {label}
                      {sourceTag && <em className="workspace-source-badge">{sourceTag}</em>}
                    </span>
                    <strong>{value}</strong>
                  </div>
                ))}
              </div>

              {activeCatalogue.components.length > 0 && (
                <div className="workspace-hud-detail-block">
                  <span className="workspace-hud-mini-label">Relevant catalogue parts ({activeCatalogue.components.length})</span>
                  <div className="workspace-part-chips">
                    {activeCatalogue.components.slice(0, 4).map((part) => (
                      <button
                        type="button"
                        key={part.id}
                        className="workspace-part-chip"
                        onClick={() => inspectIn3D(part)}
                        title={`Inspect ${part.name} in Parts Explorer & 3D view`}
                      >
                        <Crosshair size={12} aria-hidden="true" />
                        {part.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeCatalogue.symptoms.length > 0 && (
                <div className="workspace-hud-detail-block">
                  <span className="workspace-hud-mini-label">Common symptoms to watch for</span>
                  <ul className="workspace-hud-symptom-list">
                    {activeCatalogue.symptoms.map((sym) => (
                      <li key={sym}>{sym}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="workspace-observation-note">
                <Sparkles aria-hidden="true" size={16} />
                <p>{activeObservation.detail}</p>
              </div>

              <div className="workspace-hud-cta-stack">
                {activeCatalogue.components[0] && (
                  <button
                    type="button"
                    className="ui-btn ui-btn-quiet workspace-full-btn"
                    onClick={() => inspectIn3D(activeCatalogue.components[0])}
                  >
                    <Crosshair aria-hidden="true" size={16} />
                    Inspect {activeCatalogue.components[0].name} in Parts / 3D
                  </button>
                )}
                <button
                  type="button"
                  className="ui-btn ui-btn-primary workspace-full-btn"
                  onClick={() => askGuide()}
                >
                  Open in Service Guide <ArrowUpRight aria-hidden="true" size={17} />
                </button>
              </div>
            </aside>
          </div>
        </section>

        <section className="workspace-subsystems" aria-labelledby="subsystems-title">
          <div className="workspace-section-heading workspace-section-heading-compact">
            <div>
              <h2 id="subsystems-title">{vehicleName} Subsystems ({subsystems.length})</h2>
            </div>
            <p className="ui-muted">Select an architecture module to focus its region on the blueprint above.</p>
          </div>

          <div className="workspace-subsystem-list">
            {subsystems.map((subsystem) => {
              const Icon = SUBSYSTEM_ICONS[subsystem.iconKey] || Wrench;
              const isSelected = activeHotspot === subsystem.observation;
              const isActiveScanStep = isScanning && subsystems[activeScanState.stepIndex]?.id === subsystem.id;
              return (
                <button
                  type="button"
                  key={subsystem.id}
                  className={`workspace-subsystem-row ${isSelected ? 'is-selected' : ''} ${isActiveScanStep ? 'is-scanning' : ''}`}
                  onClick={() => selectHotspot(subsystem.observation)}
                  aria-pressed={isSelected}
                >
                  <span className="workspace-subsystem-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <div className="workspace-subsystem-body">
                    <div className="workspace-subsystem-title-row">
                      <strong>{subsystem.title}</strong>
                      <span className={`ui-tag ${subsystem.tone === 'warning' ? 'ui-tag-warning' : 'ui-tag-success'}`}>
                        {subsystem.status}
                      </span>
                    </div>
                    <p>{subsystem.description}</p>
                  </div>
                  <ShieldCheck aria-hidden="true" size={18} className="workspace-subsystem-arrow" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
}
