import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  BatteryCharging,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDot,
  Cpu,
  Crosshair,
  Disc,
  Droplet,
  Flame,
  Fuel,
  Gauge,
  HelpCircle,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  resolveBlueprintPartId,
  resolveVehiclePart,
  getVehicleBlueprintNames,
  getBlueprintSupportInfo,
} from '../data/bikeParts';
import { classifySafetyTier } from '../data/diagnosis';
import { STANDARD_CATEGORIES } from '../data/catalogueSchema';
import {
  getGuideProgressKey,
  loadGuideProgressMap,
  resetGuideProgressInMap,
  saveGuideProgressMap,
  toggleGuideStepInMap,
} from '../utils/storage';
import ErrorBoundary from '../components/ErrorBoundary';
import './ToolViews.css';

const BikeBlueprintViewer = lazy(() => import('../components/BikeBlueprintViewer'));

const MOTORCYCLE_POPULAR = ['Spark Plug', 'Engine Oil', 'Brake', 'Battery', 'Chain', 'Clutch'];
const SCOOTER_POPULAR = ['Spark Plug', 'Engine Oil', 'Brake', 'Battery', 'V-Belt', 'Air Filter'];

const MODULES = [
  {
    id: 'engine',
    title: 'Engine basics (4-stroke)',
    desc: 'Learn about the piston, cylinder head, valves, and the Otto cycle.',
    progress: 78,
    quizzes: [
      { question: 'What are the four strokes of a motorcycle engine in sequence?', options: ['Intake, Compression, Power, Exhaust', 'Ignition, Combustion, Speed, Rebound', 'Inlet, Spark, Drive, Cleanup'], correct: 0 },
      { question: 'What regulates the opening of intake and exhaust valves?', options: ['Spark plug ignition timing', 'Camshaft lobes rotating on the timing chain', 'Tire pressure expansion force'], correct: 1 },
    ],
  },
  {
    id: 'brakes',
    title: 'Brake systems & fluids',
    desc: 'Understand friction materials, master cylinders, caliper pressure, and safety.',
    progress: 15,
    quizzes: [
      { question: 'Why should you never clean brake discs with oil or grease?', options: ['It dissolves the metal alloy', 'It destroys friction, leading to brake failure', 'It causes squeaking noises only'], correct: 1 },
    ],
  },
];

const CATEGORIES = ['All', ...STANDARD_CATEGORIES];

/**
 * Reliable part photo viewer with automatic retry and an engineered CAD schematic
 * view when offline/unmapped, ensuring "Image unavailable" never appears.
 */
function PartImagePreview({ part, renderIcon }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState(part?.image ? 'loading' : 'schematic');

  useEffect(() => {
    setAttempt(0);
    setStatus(part?.image ? 'loading' : 'schematic');
  }, [part?.id, part?.image]);

  const resolvedSrc = useMemo(() => {
    if (!part?.image) return '';
    if (attempt === 0) return part.image;
    const sep = part.image.includes('?') ? '&' : '?';
    return `${part.image}${sep}retry=${attempt}`;
  }, [part?.image, attempt]);

  const handleImageError = () => {
    if (attempt < 1) {
      window.setTimeout(() => setAttempt((prev) => prev + 1), 250);
    } else {
      setStatus('schematic');
    }
  };

  return (
    <div className="learn-part-image-wrap">
      {status !== 'schematic' && resolvedSrc ? (
        <>
          {status === 'loading' && <div className="learn-part-image-skeleton" aria-hidden="true" />}
          <img
            key={`${part.id}-${attempt}`}
            src={resolvedSrc}
            alt={`Reference photo of ${part.name}`}
            className={`learn-part-image ${status === 'loaded' ? 'is-ready' : 'is-loading'}`}
            loading="eager"
            decoding="async"
            onLoad={() => setStatus('loaded')}
            onError={handleImageError}
          />
        </>
      ) : (
        <div className="learn-part-schematic" role="img" aria-label={`Engineering schematic for ${part.name}`}>
          <div className="learn-part-schematic-grid" aria-hidden="true" />
          <div className="learn-part-schematic-badge">
            <span className="learn-part-schematic-icon">{renderIcon(part.icon)}</span>
            <div>
              <span className="learn-part-schematic-kicker">CAD SPEC · {part.category || 'ASSEMBLY'}</span>
              <strong className="learn-part-schematic-title">{part.name}</strong>
            </div>
          </div>
          <span className="learn-part-schematic-meta">{part.difficulty || 'DIY'} · {part.interval || 'Periodic check'}</span>
        </div>
      )}
      {status === 'loaded' && part.imageCredit && (
        <span className="learn-part-image-credit">Reference · {part.imageCredit}</span>
      )}
    </div>
  );
}

export default function LearnView({
  selectedVehicle,
  vehiclesList = [],
  onSelectVehicle,
  activeSegment,
  setActiveSegment,
  selectedPart,
  setSelectedPart,
  selectedModule,
  setSelectedModule,
  showQuizResult,
  setShowQuizResult,
  quizIndex,
  setQuizIndex,
  quizScore,
  setQuizScore,
  selectedAnswer,
  setSelectedAnswer,
  inspectionRequest,
  onClearInspectionRequest,
  onAddServiceRecord,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [subcategoryFilter, setSubcategoryFilter] = useState('All');
  const [subcatOpen, setSubcatOpen] = useState(false);
  const subcatDropdownRef = useRef(null);
  const [leftTab, setLeftTab] = useState('3d');
  const [isBlueprintEnlarged, setIsBlueprintEnlarged] = useState(false);
  const [blueprintDeselected, setBlueprintDeselected] = useState(false);
  const [garageFeedback, setGarageFeedback] = useState(null);
  const [guideProgressMap, setGuideProgressMap] = useState(() => loadGuideProgressMap());
  const serviceGuideRef = useRef(null);

  useEffect(() => {
    saveGuideProgressMap(guideProgressMap);
  }, [guideProgressMap]);

  // Close subcategory dropdown on outside click
  useEffect(() => {
    if (!subcatOpen) return;
    function handleOutside(e) {
      if (subcatDropdownRef.current && !subcatDropdownRef.current.contains(e.target)) {
        setSubcatOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [subcatOpen]);

  const [prevVehicleId, setPrevVehicleId] = useState(selectedVehicle?.id);
  if (selectedVehicle?.id !== prevVehicleId) {
    setPrevVehicleId(selectedVehicle?.id);
    setCategoryFilter('All');
    setSubcategoryFilter('All');
    setSearchTerm('');
    setBlueprintDeselected(false);
    setGarageFeedback(null);
  }

  const [prevInspection, setPrevInspection] = useState(inspectionRequest);
  if (inspectionRequest !== prevInspection) {
    setPrevInspection(inspectionRequest);
    if (inspectionRequest) {
      setLeftTab('3d');
      setBlueprintDeselected(false);
    }
  }

  const getMatchSnippet = (part, query) => {
    if (!query) return null;
    const q = query.toLowerCase().trim();
    if (part.name?.toLowerCase().includes(q)) return null;
    if (part.subcategory && part.subcategory.toLowerCase().includes(q)) {
      return `Subcategory: ${part.subcategory}`;
    }
    if (part.symptoms && part.symptoms.toLowerCase().includes(q)) {
      return `Symptom: ${part.symptoms}`;
    }
    if (part.function && part.function.toLowerCase().includes(q)) {
      return `Function: ${part.function}`;
    }
    if (part.tools && part.tools.some((t) => t.toLowerCase().includes(q))) {
      const matchedTool = part.tools.find((t) => t.toLowerCase().includes(q));
      return `Tool: ${matchedTool}`;
    }
    if (part.failures && part.failures.toLowerCase().includes(q)) {
      return `Issue: ${part.failures}`;
    }
    return null;
  };

  const vehicleParts = useMemo(
    () => (Array.isArray(selectedVehicle?.parts) ? selectedVehicle.parts : []),
    [selectedVehicle?.parts],
  );

  const getCategoryCount = (category) => {
    if (category === 'All') return vehicleParts.length;
    return vehicleParts.filter((p) => p.category === category).length;
  };

  const availableSubcategories = useMemo(() => {
    const scopeParts = categoryFilter === 'All'
      ? vehicleParts
      : vehicleParts.filter((p) => p.category === categoryFilter);
    const set = new Set();
    for (const part of scopeParts) {
      if (part.subcategory) set.add(part.subcategory);
    }
    return ['All', ...set];
  }, [vehicleParts, categoryFilter]);

  const effectiveSubcategory = availableSubcategories.includes(subcategoryFilter) ? subcategoryFilter : 'All';

  const filteredParts = vehicleParts.filter((part) => {
    const search = searchTerm.toLowerCase().trim();
    const matchesSearch = !search
      || part.name?.toLowerCase().includes(search)
      || part.function?.toLowerCase().includes(search)
      || part.symptoms?.toLowerCase().includes(search)
      || part.failures?.toLowerCase().includes(search)
      || part.category?.toLowerCase().includes(search)
      || part.subcategory?.toLowerCase().includes(search)
      || part.location?.toLowerCase().includes(search)
      || part.tools?.some((t) => t.toLowerCase().includes(search));

    const matchesCategory = categoryFilter === 'All' || part.category === categoryFilter;
    const matchesSubcategory = effectiveSubcategory === 'All' || part.subcategory === effectiveSubcategory;

    return matchesSearch && matchesCategory && matchesSubcategory;
  });

  const effectivePart = filteredParts.find((part) => part.id === selectedPart?.id)
    || vehicleParts.find((part) => part.id === selectedPart?.id)
    || filteredParts[0]
    || vehicleParts[0]
    || null;

  const activeBlueprintInfo = useMemo(
    () => getBlueprintSupportInfo(effectivePart?.id),
    [effectivePart?.id],
  );
  const activeBlueprintId = activeBlueprintInfo.meshId;

  const activeVehicleStartedGuides = useMemo(() => {
    const vId = selectedVehicle?.id;
    if (!vId) return [];
    const byPartId = new Map(vehicleParts.map((p) => [p.id, p]));
    return Object.values(guideProgressMap)
      .filter((entry) => entry.vehicleId === vId && entry.completedSteps?.length > 0 && byPartId.has(entry.partId))
      .map((entry) => ({
        ...entry,
        part: byPartId.get(entry.partId),
      }));
  }, [guideProgressMap, selectedVehicle, vehicleParts]);
  const resolvedRelatedParts = useMemo(() => {
    if (!effectivePart || !Array.isArray(effectivePart.relatedParts)) return [];
    const byId = new Map(vehicleParts.map((p) => [p.id, p]));
    return effectivePart.relatedParts.map((id) => byId.get(id)).filter(Boolean);
  }, [effectivePart, vehicleParts]);
  const vehicleBlueprintNames = useMemo(
    () => getVehicleBlueprintNames(vehicleParts),
    [vehicleParts],
  );
  const validVehiclePartIds = useMemo(
    () => new Set(vehicleParts.map((p) => p.id)),
    [vehicleParts],
  );
  const resolvedMarkerPartIds = useMemo(() => {
    if (!inspectionRequest || inspectionRequest._status === 'unknown-vehicle' || inspectionRequest._status === 'missing-part') {
      return [];
    }
    const rawIds = [
      inspectionRequest.targetPartId,
      ...(Array.isArray(inspectionRequest.relatedPartIds) ? inspectionRequest.relatedPartIds : []),
    ];
    return Array.from(
      new Set(
        rawIds
          .filter((id) => typeof id === 'string' && validVehiclePartIds.has(id))
          .map(resolveBlueprintPartId)
          .filter(Boolean),
      ),
    );
  }, [inspectionRequest, validVehiclePartIds]);


  const getIcon = (iconName) => {
    const Icon = {
      Zap,
      RefreshCw,
      Wind,
      BatteryCharging,
      Droplet,
      Cpu,
      Shield,
      Settings,
      Activity,
      Disc,
      CircleDot,
      Flame,
      Fuel,
      Gauge,
    }[iconName] || HelpCircle;
    return <Icon size={18} aria-hidden="true" />;
  };

  const resetQuiz = () => {
    setQuizIndex(0);
    setQuizScore(0);
    setShowQuizResult(false);
    setSelectedAnswer(null);
  };

  const handleNextQuiz = () => {
    if (!selectedModule?.quizzes?.[quizIndex] || selectedAnswer === null) return;
    const currentQuiz = selectedModule.quizzes[quizIndex];
    const nextScore = quizScore + (selectedAnswer === currentQuiz.correct ? 1 : 0);
    setQuizScore(nextScore);
    if (quizIndex + 1 < selectedModule.quizzes.length) {
      setQuizIndex(quizIndex + 1);
      setSelectedAnswer(null);
    } else {
      setShowQuizResult(true);
    }
  };

  const renderParts = () => {
    const isSearching = searchTerm.trim().length > 0;

    const CAD_ASSEMBLIES = [
      { id: 'engine', name: 'Engine & Lubrication Core', filterKeys: ['Engine & Internals', 'Cooling & Lubrication'] },
      { id: 'transmission', name: 'Clutch & Final Transmission', filterKeys: ['Clutch & Transmission'] },
      { id: 'intake', name: 'Fuel, Intake & Exhaust', filterKeys: ['Fuel & Intake', 'Exhaust System'] },
      { id: 'electrical', name: 'Electrical, Ignition & Controls', filterKeys: ['Electrical & Ignition', 'Controls & Accessories'] },
      { id: 'chassis', name: 'Brakes, Suspension, Wheels & Frame', filterKeys: ['Braking System', 'Suspension & Steering', 'Wheels & Tyres', 'Frame & Body'] },
    ];

    const renderPartButton = (part) => {
      const isSelected = effectivePart?.id === part.id;
      const matchSnippet = isSearching ? getMatchSnippet(part, searchTerm) : null;
      return (
        <button
          type="button"
          key={part.id}
          className={`cad-part-node ${isSelected ? 'is-active' : ''}`}
          onClick={() => {
            setBlueprintDeselected(false);
            setSelectedPart(part);
          }}
        >
          <div className="cad-part-left">
            <span className="cad-part-icon">{getIcon(part.icon)}</span>
            <span className="cad-part-name">{part.name}</span>
          </div>
          <div className="cad-part-right">
            <span className="cad-part-diff">{part.difficulty || 'DIY'}</span>
          </div>
          {matchSnippet && (
            <div className="learn-part-match-snippet">
              <span className="learn-match-tag">Matched:</span> {matchSnippet}
            </div>
          )}
        </button>
      );
    };

    return (
      <>
        <div className="ui-card learn-search-card">
          <div className="learn-search-input-wrap">
            <Search className="learn-search-icon" size={18} aria-hidden="true" />
            <input
              className="ui-input learn-search-input"
              aria-label="Search vehicle parts"
              type="search"
              placeholder="Search 35+ components, symptoms (e.g. misfire, starting), or tools..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
            <div className="learn-search-controls">
              <span className="learn-search-count">
                {filteredParts.length} {filteredParts.length === 1 ? 'part' : 'parts'}
              </span>
              {searchTerm && (
                <button
                  type="button"
                  className="learn-search-clear"
                  onClick={() => setSearchTerm('')}
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
              {!searchTerm && categoryFilter === 'All' && (
                <button
                  type="button"
                  className="ui-btn ui-btn-quiet learn-toggle-list-btn"
                  onClick={() => setLeftTab(leftTab === '3d' ? 'tree' : '3d')}
                  style={{ fontSize: '0.75rem', padding: '3px 8px', marginLeft: '6px' }}
                >
                  {leftTab === '3d' ? 'View CAD tree' : 'View 3D model'}
                </button>
              )}
            </div>
          </div>

          <div className="learn-quick-searches" aria-label="Popular searches">
            <span className="tool-inline"><Flame size={14} color="#b96a2b" aria-hidden="true" /> Popular:</span>
            {(selectedVehicle?.type?.toLowerCase() === 'scooter' ? SCOOTER_POPULAR : MOTORCYCLE_POPULAR).map((query) => (
              <button
                type="button"
                key={query}
                className={`learn-quick-chip ${searchTerm.toLowerCase() === query.toLowerCase() ? 'is-active' : ''}`}
                onClick={() => {
                  setSearchTerm(query);
                  const found = vehicleParts.find((p) => p.name?.toLowerCase().includes(query.toLowerCase()));
                  if (found) {
                    setBlueprintDeselected(false);
                    setSelectedPart(found);
                    setLeftTab('3d');
                  }
                }}
              >
                {query}
              </button>
            ))}
          </div>

          <div className="learn-filters" aria-label="Part categories">
            {CATEGORIES.map((category) => {
              const count = getCategoryCount(category);
              if (category !== 'All' && count === 0) return null;
              return (
                <button
                  type="button"
                  key={category}
                  className={`ui-btn learn-filter ${categoryFilter === category ? 'is-active' : ''}`}
                  aria-pressed={categoryFilter === category}
                  onClick={() => {
                    setCategoryFilter(category);
                    setSubcategoryFilter('All');
                  }}
                >
                  {category}
                  {count > 0 && <span className="learn-filter-count">({count})</span>}
                </button>
              );
            })}
          </div>

          {categoryFilter !== 'All' && availableSubcategories.length > 1 && (
            <div className="learn-subcat-row" ref={subcatDropdownRef}>
              <span className="tool-inline">Subcategory:</span>
              <div className="learn-subcat-dropdown">
                <button
                  type="button"
                  className={`learn-subcat-trigger ${effectiveSubcategory !== 'All' ? 'is-active' : ''}`}
                  onClick={() => setSubcatOpen((o) => !o)}
                  aria-haspopup="listbox"
                  aria-expanded={subcatOpen}
                >
                  <span>{effectiveSubcategory === 'All' ? 'All subcategories' : effectiveSubcategory}</span>
                  <ChevronDown size={13} className={`learn-subcat-chevron ${subcatOpen ? 'is-open' : ''}`} aria-hidden="true" />
                </button>
                {subcatOpen && (
                  <div className="learn-subcat-menu" role="listbox" aria-label="Subcategory filter">
                    <button
                      type="button"
                      role="option"
                      aria-selected={effectiveSubcategory === 'All'}
                      className={`learn-subcat-option ${effectiveSubcategory === 'All' ? 'is-selected' : ''}`}
                      onClick={() => { setSubcategoryFilter('All'); setSubcatOpen(false); }}
                    >
                      All subcategories
                    </button>
                    {availableSubcategories.map((subcat) => (
                      <button
                        type="button"
                        role="option"
                        key={subcat}
                        aria-selected={effectiveSubcategory === subcat}
                        className={`learn-subcat-option ${effectiveSubcategory === subcat ? 'is-selected' : ''}`}
                        onClick={() => { setSubcategoryFilter(subcat); setSubcatOpen(false); }}
                      >
                        {subcat}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeVehicleStartedGuides.length > 0 && (
            <div className="learn-resume-strip" aria-label="Resume in-progress service guides">
              <span className="tool-inline">Resume guides:</span>
              {activeVehicleStartedGuides.map((entry) => (
                <button
                  type="button"
                  key={`${entry.vehicleId}:${entry.partId}`}
                  className={`learn-quick-chip ${effectivePart?.id === entry.partId ? 'is-active' : ''}`}
                  onClick={() => {
                    setBlueprintDeselected(false);
                    setSelectedPart(entry.part);
                    window.setTimeout(() => {
                      serviceGuideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  }}
                >
                  {entry.part.name} ({entry.completedSteps.length}/{entry.totalSteps})
                </button>
              ))}
            </div>
          )}
        </div>

        {(inspectionRequest?._status === 'unknown-vehicle' || inspectionRequest?._status === 'missing-part') && (
          <div className="tool-notice" role="status" style={{ marginBottom: '12px', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <div>
              <strong>Requested 3D inspection target unavailable</strong>
              <div>
                {inspectionRequest._status === 'unknown-vehicle'
                  ? `Vehicle ID "${inspectionRequest.vehicleId || 'unknown'}" was not found in the active garage or catalogue. Showing ${selectedVehicle?.name || 'current vehicle'} instead.`
                  : `Component "${inspectionRequest.targetPartId || 'unknown'}" does not exist in ${inspectionRequest.vehicleName || selectedVehicle?.name || 'this vehicle'}'s parts catalogue.`}
              </div>
            </div>
            {onClearInspectionRequest && (
              <button type="button" className="ui-btn ui-btn-quiet" onClick={onClearInspectionRequest}>
                Dismiss
              </button>
            )}
          </div>
        )}

        <div className="learn-parts-layout">
          {/* LEFT WORKSTATION: 3D Section View Blueprint & CAD Tree Navigation */}
          <div className="learn-workbench-left">
            <div className="learn-workbench-nav">
              <div className="learn-workbench-tabs">
                <button
                  type="button"
                  className={`learn-workbench-tab ${leftTab === '3d' ? 'is-active' : ''}`}
                  onClick={() => setLeftTab('3d')}
                  aria-pressed={leftTab === '3d'}
                >
                  <Cpu size={14} aria-hidden="true" />
                  3D Blueprint
                </button>
                <button
                  type="button"
                  className={`learn-workbench-tab ${leftTab === 'tree' ? 'is-active' : ''}`}
                  onClick={() => setLeftTab('tree')}
                  aria-pressed={leftTab === 'tree'}
                >
                  <Settings size={14} aria-hidden="true" />
                  CAD Assembly Tree ({filteredParts.length})
                </button>
              </div>
              <div className="learn-workbench-actions">
                <span className="learn-workbench-chip">
                  {leftTab === '3d' ? 'INTERACTIVE 3D' : `${filteredParts.length} NODES`}
                </span>
              </div>
            </div>

            {leftTab === '3d' ? (
              <div className="learn-3d-shell is-primary-workbench">
                <div className="learn-3d-canvas is-blueprint">
                  <ErrorBoundary
                    title="3D Blueprint viewer could not load"
                    description="Switch to CAD Assembly Tree or review component details on the right."
                    resetLabel="Retry 3D viewer"
                  >
                    <Suspense fallback={<div className="ui-empty">Loading 3D blueprint…</div>}>
                      <BikeBlueprintViewer
                        selectedPartId={blueprintDeselected ? null : activeBlueprintId}
                        markerPartIds={resolvedMarkerPartIds}
                        partNames={vehicleBlueprintNames}
                        vehicleId={selectedVehicle?.id}
                        vehicleType={selectedVehicle?.type}
                        vehicleName={selectedVehicle?.name}
                        onSelectPart={(id) => {
                          if (!id) {
                            setBlueprintDeselected(true);
                            return;
                          }
                          const found = resolveVehiclePart(id, vehicleParts);
                          if (found) {
                            setBlueprintDeselected(false);
                            setSelectedPart(found);
                          }
                        }}
                        isEnlarged={isBlueprintEnlarged}
                        onToggleEnlarge={setIsBlueprintEnlarged}
                      />
                    </Suspense>
                  </ErrorBoundary>
                </div>
                <div className="learn-3d-footer">
                  <div className="learn-3d-footer-status">
                    <span className={`learn-3d-status-dot ${!blueprintDeselected && activeBlueprintInfo.isIndependentlySelectable ? 'is-synced' : 'is-spec'}`} aria-hidden="true" />
                    <span>
                      {blueprintDeselected
                        ? 'No 3D mesh selected · Click any mesh or select from CAD Tree'
                        : activeBlueprintInfo.supportLevel === 'direct'
                          ? `3D Node: ${effectivePart?.name} · Click any mesh to switch`
                          : activeBlueprintInfo.supportLevel === 'assembly'
                            ? `Parent 3D Highlight: ${effectivePart?.name} (no dedicated sub-mesh in stylised CAD)`
                            : `Catalogue Spec Only: ${effectivePart?.name || 'Component'} · No 3D mesh in current viewer`}
                    </span>
                  </div>
                  <div className="learn-3d-footer-actions">
                    <button
                      type="button"
                      className="ui-btn ui-btn-quiet"
                      onClick={() => setLeftTab('tree')}
                    >
                      Browse CAD Tree <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
                <div className="cad-assembly-tree" aria-label="Vehicle parts CAD tree">
                {vehicleParts.length === 0 ? (
                  <div className="ui-empty">
                    <strong>No parts catalogue available for {selectedVehicle?.name || 'this vehicle'}</strong>
                    <span>
                      Custom session profiles do not include verified manufacturer component data. Switch to a supported built-in vehicle above or review Guides &amp; quizzes.
                    </span>
                  </div>
                ) : filteredParts.length === 0 ? (
                  <div className="ui-empty">
                    No components match "{searchTerm}".
                    <br />
                    <button
                      type="button"
                      className="ui-btn ui-btn-quiet"
                      style={{ marginTop: '10px' }}
                      onClick={() => {
                        setSearchTerm('');
                        setCategoryFilter('All');
                      }}
                    >
                      Reset search & filters
                    </button>
                  </div>
                ) : (
                  CAD_ASSEMBLIES.map((assembly) => {
                    const partsInAssembly = filteredParts.filter((p) =>
                      assembly.filterKeys.includes(p.category)
                    );
                    if (partsInAssembly.length === 0) return null;
                    return (
                      <div key={assembly.id} className="cad-assembly-group">
                        <div className="cad-assembly-header">
                          <span className="cad-assembly-title">{assembly.name}</span>
                          <span className="cad-assembly-count">{partsInAssembly.length} CAD NODES</span>
                        </div>
                        <div className="cad-assembly-nodes">
                          {partsInAssembly.map(renderPartButton)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Compressed Component Information */}
          {effectivePart ? (
            <article className="ui-card learn-detail learn-detail-compact">
              <div className="tool-meta tool-meta-split">
                <div>
                  <span className="ui-eyebrow">{effectivePart.category}{effectivePart.subcategory ? ` · ${effectivePart.subcategory}` : ''} · {selectedVehicle.name}</span>
                  <h2>{effectivePart.name}</h2>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {leftTab !== '3d' && Boolean(activeBlueprintInfo.meshId) && (
                    <button
                      type="button"
                      className="ui-btn ui-btn-quiet"
                      onClick={() => {
                        setBlueprintDeselected(false);
                        setLeftTab('3d');
                      }}
                    >
                      <Crosshair size={14} aria-hidden="true" /> Inspect in 3D
                    </button>
                  )}
                  <span className="ui-tag ui-tag-success">{effectivePart.maintenanceLevel || effectivePart.difficulty}</span>
                </div>
              </div>

              <PartImagePreview part={effectivePart} renderIcon={getIcon} />

              {inspectionRequest && inspectionRequest._status !== 'unknown-vehicle' && inspectionRequest._status !== 'missing-part' && inspectionRequest.targetPartId === effectivePart.id && (
                <div className="tool-notice" role="note" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', flex: '1 1 240px' }}>
                    <Crosshair size={17} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div>
                      <strong>
                        Suggested by your diagnosis
                        {typeof inspectionRequest.confidence === 'number' ? ` · ${Math.round(inspectionRequest.confidence * 100)}% rule match` : ''}
                        {inspectionRequest.inspectionLevel ? ` · ${inspectionRequest.inspectionLevel} focus` : ''}
                      </strong>
                      <div>
                        {inspectionRequest.reason || 'This part was flagged as worth inspecting first.'} This is a possibility to check, not a confirmed fault.
                      </div>
                      {!activeBlueprintInfo.meshId && (
                        <div className="ui-muted" style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                          3D mesh highlight unavailable for this specific part in the stylised CAD view — inspect specifications and service guide below.
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ui-btn ui-btn-quiet"
                      onClick={() => serviceGuideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                    >
                      Jump to Service Guide
                    </button>
                    {onClearInspectionRequest && (
                      <button type="button" className="ui-btn ui-btn-quiet" onClick={onClearInspectionRequest}>
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="learn-detail-copy">
                <strong>Purpose &amp; Location</strong>
                <br />
                {effectivePart.purpose || effectivePart.function}
                {effectivePart.location && (
                  <p className="ui-muted" style={{ marginTop: '6px', fontSize: '0.84rem' }}>
                    <strong>Location:</strong> {effectivePart.location} · <strong>3D Status:</strong> {activeBlueprintInfo.label}
                  </p>
                )}
              </div>

              <div className="ui-grid-two learn-part-metrics">
                <div className="diagnose-stat">
                  <span className="ui-label">Symptoms</span>
                  <strong>{effectivePart.symptoms}</strong>
                </div>
                <div className="diagnose-stat">
                  <span className="ui-label">Check interval</span>
                  <strong>{effectivePart.serviceInterval || effectivePart.interval}</strong>
                </div>
              </div>

              {effectivePart.specifications && Object.keys(effectivePart.specifications).length > 0 && (
                <div className="learn-detail-copy" aria-label="Component specifications">
                  <strong>Specifications &amp; Compatibility</strong>
                  <div className="ui-grid-two learn-part-metrics" style={{ marginTop: '8px' }}>
                    {Object.entries(effectivePart.specifications).map(([specKey, specVal]) => (
                      <div key={specKey} className="diagnose-stat">
                        <span className="ui-label">{specKey}</span>
                        <strong>{specVal}</strong>
                      </div>
                    ))}
                  </div>
                  {effectivePart.vehicleCompatibility && (
                    <p className="ui-muted" style={{ marginTop: '8px', fontSize: '0.82rem' }}>
                      <strong>Compatibility:</strong> {effectivePart.vehicleCompatibility}
                    </p>
                  )}
                </div>
              )}

              {(effectivePart.safetyWarnings || effectivePart.safety) && (
                <div className="tool-notice">
                  <ShieldAlert size={17} aria-hidden="true" />
                  <div>
                    <strong>Safety first</strong>
                    {effectivePart.safetyWarnings || effectivePart.safety}
                  </div>
                </div>
              )}

              {(() => {
                const safetyTier = classifySafetyTier(effectivePart);
                const inspectList = Array.isArray(effectivePart.inspectionSteps) ? effectivePart.inspectionSteps : [];
                const procedureList = Array.isArray(effectivePart.diySteps) ? effectivePart.diySteps : [];
                const allGuideSteps = [
                  ...inspectList.map((text, idx) => ({
                    stepKey: `inspect-${idx}`,
                    phase: 'Preliminary inspection',
                    text,
                  })),
                  ...procedureList.map((text, idx) => ({
                    stepKey: `service-${idx}`,
                    phase: 'Guided maintenance check',
                    text,
                  })),
                ];
                const guideKey = getGuideProgressKey(selectedVehicle?.id, effectivePart.id);
                const savedEntry = guideKey ? guideProgressMap[guideKey] : null;
                const validStepKeys = new Set(allGuideSteps.map((s) => s.stepKey));
                const checkedSet = new Set(
                  (savedEntry?.completedSteps || []).filter((k) => validStepKeys.has(k)),
                );
                const completedCount = checkedSet.size;
                const totalSteps = allGuideSteps.length;
                const progressPct = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0;
                const toolsList = Array.isArray(effectivePart.requiredTools) && effectivePart.requiredTools.length > 0
                  ? effectivePart.requiredTools
                  : Array.isArray(effectivePart.tools) && effectivePart.tools.length > 0
                    ? effectivePart.tools
                    : ['Standard inspection light / hand tools'];

                return (
                  <section id="service-guide-card" ref={serviceGuideRef} className="learn-guide-box" aria-label={`Service guide for ${effectivePart.name}`}>
                    <div className="learn-guide-top">
                      <div>
                        <span className="ui-eyebrow">Vehicle-specific guide · {selectedVehicle.name}</span>
                        <h3>Service Guide: {effectivePart.name}</h3>
                      </div>
                      <span className={`en-safety-badge is-${safetyTier.tier}`}>
                        {safetyTier.label}
                      </span>
                    </div>

                    <div className="learn-guide-meta-grid">
                      <div className="diagnose-stat">
                        <span className="ui-label">Difficulty / Safety</span>
                        <strong>{effectivePart.maintenanceLevel || effectivePart.difficulty || safetyTier.label}</strong>
                      </div>
                      <div className="diagnose-stat">
                        <span className="ui-label">Estimated duration</span>
                        <strong>{effectivePart.estimatedDuration || 'Unavailable — confirm in OEM manual'}</strong>
                      </div>
                      <div className="diagnose-stat">
                        <span className="ui-label">Est. parts (non-OEM)</span>
                        <strong>{effectivePart.estimatedCost || effectivePart.cost || 'Unavailable'}</strong>
                      </div>
                    </div>

                    <div>
                      <span className="ui-label">Required tools</span>
                      <p className="ui-muted learn-tools" style={{ marginTop: '4px' }}>
                        {toolsList.join(' · ')}
                      </p>
                    </div>

                    <div className={`learn-guide-safety-note is-${safetyTier.tier}`}>
                      <strong><ShieldAlert size={14} aria-hidden="true" /> {safetyTier.label}</strong>
                      <span>{safetyTier.summary} Educational guidance only — never work under an unsupported bike, on hot exhausts, or near moving drivetrains; always verify tolerances in the official service manual.</span>
                    </div>

                    {totalSteps > 0 ? (
                      <div>
                        <div className="learn-guide-progress-head">
                          <div>
                            <span className="ui-label" style={{ marginBottom: 0 }}>
                              Step-by-step checklist ({completedCount} of {totalSteps} reviewed · {progressPct}%)
                            </span>
                            {completedCount > 0 && completedCount < totalSteps && (
                              <span className="learn-guide-resume-badge">In progress · Saved locally</span>
                            )}
                            {completedCount > 0 && completedCount === totalSteps && (
                              <span className="learn-guide-done-badge">Checklist reviewed</span>
                            )}
                          </div>
                          {completedCount > 0 && (
                            <button
                              type="button"
                              className="ui-btn ui-btn-quiet"
                              style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                              onClick={() => setGuideProgressMap((prev) => resetGuideProgressInMap(prev, selectedVehicle?.id, effectivePart.id))}
                            >
                              <RotateCcw size={12} aria-hidden="true" /> Reset progress
                            </button>
                          )}
                        </div>
                        <div className="learn-guide-progress-track" aria-hidden="true">
                          <div className="learn-guide-progress-fill" style={{ width: `${progressPct}%` }} />
                        </div>

                        <ol className="learn-guide-checklist">
                          {allGuideSteps.map((step, index) => {
                            const isChecked = checkedSet.has(step.stepKey);
                            return (
                              <li key={step.stepKey}>
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={isChecked}
                                  className={`learn-guide-step-btn ${isChecked ? 'is-checked' : ''}`}
                                  onClick={() => setGuideProgressMap((prev) => toggleGuideStepInMap(prev, {
                                    vehicleId: selectedVehicle?.id,
                                    partId: effectivePart.id,
                                    partName: effectivePart.name,
                                    stepKey: step.stepKey,
                                    totalSteps,
                                  }))}
                                >
                                  <span className="learn-guide-step-icon" aria-hidden="true">
                                    {isChecked ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                                  </span>
                                  <span className="learn-guide-step-content">
                                    <span className="learn-guide-step-phase">
                                      Step {index + 1} · {step.phase}
                                    </span>
                                    <span className="learn-guide-step-text">{step.text}</span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                        <p className="ui-muted" style={{ fontSize: '0.76rem', marginTop: '6px' }}>
                          Checking off steps tracks your walkthrough progress in this browser and does not automatically verify repair completion.
                        </p>
                      </div>
                    ) : (
                      <p className="ui-muted">Vehicle-specific step procedure unavailable — consult your official manual.</p>
                    )}

                    <div className="learn-guide-obs-grid">
                      <div className="learn-guide-obs-card">
                        <span className="ui-label">Expected observation (Normal)</span>
                        <p>
                          Clean, intact assembly performing its function ({effectivePart.purpose || effectivePart.function || 'refer to manual'}) without leaks, cracks, scorching, or abnormal play. Check model-specific limits in your {selectedVehicle.name} owner&apos;s manual.
                        </p>
                      </div>
                      <div className="learn-guide-obs-card is-abnormal">
                        <span className="ui-label">Problem indicators (Abnormal)</span>
                        <p>
                          {effectivePart.symptoms || effectivePart.failures || 'Unusual noise, looseness, contamination, overheating marks, fluid seepage, or uneven wear.'}
                        </p>
                      </div>
                    </div>

                    <div className="learn-guide-next-box">
                      <span className="ui-label">Next action</span>
                      <p>
                        {safetyTier.professionalRecommended
                          ? 'If you spot abnormal wear, leakage, or slack beyond visual tolerance, do not attempt unverified repairs — schedule a qualified technician and log the inspection below.'
                          : 'If everything looks normal, log your inspection check in Digital Garage. If an abnormal sign matches your symptoms, review Service Guide limits or visit a mechanic.'}
                      </p>
                    </div>

                    {effectivePart.manufacturerReference && (
                      <p className="ui-muted" style={{ fontSize: '0.78rem', margin: 0 }}>
                        <strong>Reference basis:</strong> {effectivePart.manufacturerReference}
                      </p>
                    )}

                    {typeof onAddServiceRecord === 'function' && (
                      <div>
                        <div className="tool-inline">
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => {
                              const ok = onAddServiceRecord({
                                vehicleId: selectedVehicle?.id || null,
                                vehicleName: selectedVehicle?.name || '',
                                title: `${effectivePart.name} inspected`,
                                desc: `Reviewed inspection checklist for ${effectivePart.name} on ${selectedVehicle?.name || 'vehicle'}.`,
                                category: 'Inspection',
                                status: 'inspected',
                                dedupeKey: `learn-inspect:${selectedVehicle?.id || 'none'}:${effectivePart.id}`,
                                date: new Date().toISOString().split('T')[0],
                              });
                              setGarageFeedback({
                                partId: effectivePart.id,
                                text: ok === false ? 'Inspection already logged for this part today.' : `Logged "${effectivePart.name} inspected" to Garage.`,
                              });
                            }}
                          >
                            Record inspection in Garage
                          </button>
                          <button
                            type="button"
                            className="ui-btn ui-btn-quiet"
                            onClick={() => {
                              const ok = onAddServiceRecord({
                                vehicleId: selectedVehicle?.id || null,
                                vehicleName: selectedVehicle?.name || '',
                                title: `${effectivePart.name} maintenance completed`,
                                desc: `Recorded user-confirmed maintenance for ${effectivePart.name}.`,
                                category: 'Maintenance',
                                status: 'maintenance',
                                dedupeKey: `learn-maint:${selectedVehicle?.id || 'none'}:${effectivePart.id}`,
                                date: new Date().toISOString().split('T')[0],
                              });
                              setGarageFeedback({
                                partId: effectivePart.id,
                                text: ok === false ? 'Maintenance entry already logged today.' : `Logged "${effectivePart.name} maintenance" to Garage.`,
                              });
                            }}
                          >
                            Log maintenance done
                          </button>
                        </div>
                        {garageFeedback?.partId === effectivePart.id && (
                          <p className="ui-muted" role="status" aria-live="polite" style={{ fontSize: '0.8rem', marginTop: '6px', color: '#4fb477' }}>
                            {garageFeedback.text}
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}

              {resolvedRelatedParts.length > 0 && (
                <div className="learn-quick-searches" aria-label="Related components">
                  <span className="tool-inline">Related components:</span>
                  {resolvedRelatedParts.map((relPart) => (
                    <button
                      type="button"
                      key={relPart.id}
                      className="learn-quick-chip"
                      onClick={() => {
                        setCategoryFilter('All');
                        setSubcategoryFilter('All');
                        setSearchTerm('');
                        setBlueprintDeselected(false);
                        setSelectedPart(relPart);
                      }}
                    >
                      {relPart.name}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ) : vehicleParts.length === 0 ? (
            <div className="ui-empty">
              <strong>Component guide unavailable</strong>
              <span>No verified component metadata is stored for {selectedVehicle?.name || 'this custom vehicle'}.</span>
            </div>
          ) : (
            <div className="ui-empty">Choose a part to see its guide.</div>
          )}
        </div>
    </>
    );
  };

  const renderEducation = () => {
    if (!selectedModule) {
      return (
        <div className="learn-modules">
          {MODULES.map((module) => (
            <button type="button" key={module.id} className="learn-module" onClick={() => { setSelectedModule(module); resetQuiz(); }}>
                 <div className="learn-module-body"><h3>{module.title}</h3><p>{module.desc}</p><div className="tool-meta learn-module-progress"><span className="ui-label">Progress</span><span className="ui-muted">{module.progress}%</span></div><div className="learn-progress"><span style={{ width: `${module.progress}%` }} /></div></div>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          ))}
        </div>
      );
    }

    const currentQuiz = selectedModule.quizzes[Math.min(quizIndex, selectedModule.quizzes.length - 1)];
    return (
      <section className="ui-card ui-stack">
         <div className="tool-meta tool-meta-split"><div><span className="ui-eyebrow">Learning module</span><h2 className="ui-title learn-module-title">{selectedModule.title}</h2></div><button type="button" className="ui-btn ui-btn-quiet" onClick={() => setSelectedModule(null)}>Back to modules</button></div>
        {!showQuizResult && currentQuiz ? (
          <>
            <span className="ui-tag ui-tag-demo">Question {quizIndex + 1} of {selectedModule.quizzes.length}</span>
             <h3 className="quiz-question">{currentQuiz.question}</h3>
             <div className="ui-stack quiz-options">{currentQuiz.options.map((option, index) => <button type="button" key={option} className={`quiz-option ${selectedAnswer === index ? 'is-selected' : ''}`} aria-pressed={selectedAnswer === index} onClick={() => setSelectedAnswer(index)}>{option}</button>)}</div>
            <button type="button" className="ui-btn ui-btn-primary" disabled={selectedAnswer === null} onClick={handleNextQuiz}>Next question <ChevronRight size={15} aria-hidden="true" /></button>
          </>
        ) : (
           <div className="learn-quiz-complete"><div><Award size={35} aria-hidden="true" /><h3>Module quiz complete</h3><p className="ui-muted">You scored {quizScore} out of {selectedModule.quizzes.length} correctly.</p><button type="button" className="ui-btn ui-btn-primary" onClick={resetQuiz}>Retry quiz</button></div></div>
        )}
      </section>
    );
  };

  return (
    <main className="tool-view">
      <div className="tool-page">
        <header className="tool-header">
           <div><span className="ui-eyebrow">Learn</span><h1 className="ui-title">Parts and guides</h1><p className="ui-muted">Reference material for {selectedVehicle.name}, with interactive 3D CAD exploration and local quizzes.</p></div>
        </header>
        {vehiclesList.length > 1 && onSelectVehicle && (
          <div className="learn-filters" role="group" aria-label="Switch 3D blueprint model" style={{ marginBottom: '14px' }}>
            {vehiclesList.map((v) => {
              const isSelected = selectedVehicle?.id === v.id;
              return (
                <button
                  type="button"
                  key={v.id}
                  className={`ui-btn learn-filter ${isSelected ? 'is-active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectVehicle(v)}
                >
                  {v.name}
                </button>
              );
            })}
          </div>
        )}
        <div className="learn-tabs" role="tablist" aria-label="Learning sections">
          <button type="button" role="tab" aria-selected={activeSegment === 'parts'} className={`ui-btn learn-tab ${activeSegment === 'parts' ? 'is-active' : ''}`} onClick={() => { setActiveSegment('parts'); setSelectedModule(null); }}>Parts explorer</button>
          <button type="button" role="tab" aria-selected={activeSegment === 'educational'} className={`ui-btn learn-tab ${activeSegment === 'educational' ? 'is-active' : ''}`} onClick={() => setActiveSegment('educational')}>Guides & quizzes</button>
        </div>
        {activeSegment === 'parts' ? renderParts() : renderEducation()}
      </div>
    </main>
  );
}
