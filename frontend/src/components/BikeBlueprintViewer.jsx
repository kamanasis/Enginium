import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Layers, Maximize2, Minimize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { BIKE_PARTS, BIKE_PART_IDS, BIKE_SPEC, PLACEMENT_LEVELS, VEHICLE_SPECS } from '../data/bikeParts';
import { createBikeScene } from '../viewer/bikeScene';
import '../viewer/bikeBlueprint.css';

const PART_COUNT = BIKE_PARTS.filter((part) => part.selectable !== false).length;

function resolveSpecKey(vehicleId = '', vehicleType = '') {
  const id = String(vehicleId || '').toLowerCase();
  const type = String(vehicleType || '').toLowerCase();
  if (id === 'splendor') return 'commuter';
  if (id === 'pulsar') return 'pulsar';
  if (type === 'scooter' || id === 'activa') return 'scooter';
  if (id === 'continental-gt-650' || id.includes('gt-650') || id.includes('gt650')) return 'gt650';
  if (id === 'hunter-350' || id.includes('hunter')) return 'hunter350';
  if (id === 'classic350' || id.includes('classic')) return 'classic350';
  return 'custom';
}

/**
 * Interactive blueprint bike. The three.js scene is created once; props only
 * change which part is highlighted and which numbered markers blink.
 */
export default function BikeBlueprintViewer({
  selectedPartId = null,
  markerPartIds = [],
  partNames = {},
  vehicleId = 'splendor',
  vehicleType = 'Motorcycle',
  vehicleName = '',
  onSelectPart,
  debug = false,
  isEnlarged: controlledIsEnlarged,
  onToggleEnlarge,
}) {
  const wrapRef = useRef(null);
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const explodeTextRef = useRef(null);
  const explodeBarRef = useRef(null);
  const explodeSliderRef = useRef(null);
  const dimsRef = useRef(null);
  const markerEls = useRef(new Map());
  const onSelectRef = useRef(onSelectPart);

  const [internalEnlarged, setInternalEnlarged] = useState(false);
  const [hoveredPartId, setHoveredPartId] = useState(null);
  const [manualExplode, setManualExplode] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const isEnlarged = controlledIsEnlarged !== undefined ? controlledIsEnlarged : internalEnlarged;

  const toggleEnlarge = useCallback(() => {
    const next = !isEnlarged;
    if (onToggleEnlarge) {
      onToggleEnlarge(next);
    } else {
      setInternalEnlarged(next);
    }

    try {
      if (next) {
        if (!document.fullscreenElement && wrapRef.current?.requestFullscreen) {
          wrapRef.current.requestFullscreen().catch(() => {});
        }
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
      }
    } catch {
      // safe fallback
    }
  }, [isEnlarged, onToggleEnlarge]);

  useEffect(() => {
    if (!isEnlarged) return undefined;
    const onGlobalKeyDown = (e) => {
      if (e.key === 'Escape') {
        toggleEnlarge();
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [isEnlarged, toggleEnlarge]);

  useEffect(() => {
    if (isEnlarged) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isEnlarged]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && isEnlarged) {
        if (onToggleEnlarge) onToggleEnlarge(false);
        else setInternalEnlarged(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [isEnlarged, onToggleEnlarge]);

  useEffect(() => {
    onSelectRef.current = onSelectPart;
  }, [onSelectPart]);

  const markerIds = markerPartIds.filter((id) => BIKE_PART_IDS.has(id));
  const markerKey = markerIds.join('|');

  const handleFrame = useCallback((frame) => {
    const percent = Math.round(frame.explosion * 100);
    if (explodeTextRef.current && explodeTextRef.current.textContent !== `${percent}%`) {
      explodeTextRef.current.textContent = `${percent}%`;
    }
    if (dimsRef.current) dimsRef.current.style.opacity = String(Math.max(0, 1 - frame.explosion * 3).toFixed(2));
    if (explodeBarRef.current) explodeBarRef.current.style.transform = `scaleX(${frame.explosion.toFixed(3)})`;
    if (explodeSliderRef.current && !frame.isManualExplosion && document.activeElement !== explodeSliderRef.current) {
      explodeSliderRef.current.value = String(percent);
    }
    for (const marker of frame.markers) {
      const el = markerEls.current.get(marker.id);
      if (!el) continue;
      el.style.transform = `translate(${marker.x.toFixed(1)}px, ${marker.y.toFixed(1)}px)`;
      el.style.visibility = marker.visible ? 'visible' : 'hidden';
    }
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const scene = createBikeScene({
      container: mountRef.current,
      onSelect: (id) => onSelectRef.current?.(id),
      onHover: (id) => setHoveredPartId(id),
      onFrame: handleFrame,
      onContextLostChange: setContextLost,
      reducedMotion,
    });
    sceneRef.current = scene;
    const wrap = wrapRef.current;
    if (!scene) {
      wrap.dataset.unavailable = 'true';
      return undefined;
    }
    delete wrap.dataset.unavailable;
    const exposeDebug = debug || import.meta.env.DEV;
    if (exposeDebug) window.__bikeViewer = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
      if (exposeDebug && window.__bikeViewer === scene) delete window.__bikeViewer;
    };
  }, [handleFrame, debug]);

  const handleReset = useCallback(() => {
    sceneRef.current?.reassemble();
    setManualExplode(false);
    if (explodeSliderRef.current) explodeSliderRef.current.value = '0';
  }, []);

  const toggleExplode = useCallback(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (manualExplode) {
      scene.setExplosion(null);
      setManualExplode(false);
    } else {
      scene.setExplosion(0.8);
      setManualExplode(true);
      if (explodeSliderRef.current) explodeSliderRef.current.value = '80';
    }
  }, [manualExplode]);

  useEffect(() => {
    sceneRef.current?.setSelected(selectedPartId);
  }, [selectedPartId]);

  useEffect(() => {
    sceneRef.current?.setMarkers(markerKey ? markerKey.split('|') : []);
  }, [markerKey]);

  const nameOf = (id) => partNames[id] || id;
  const focusId = selectedPartId && BIKE_PART_IDS.has(selectedPartId) ? selectedPartId : markerIds[0];
  const focusPart = focusId ? BIKE_PARTS.find((part) => part.id === focusId) : null;
  const specKey = resolveSpecKey(vehicleId, vehicleType);
  const activeSpec = VEHICLE_SPECS[specKey] || BIKE_SPEC;
  const modelCode = activeSpec.code || specKey.toUpperCase();

  const handleKeyDown = (event) => {
    const scene = sceneRef.current;
    if (event.key === 'Escape') {
      if (isEnlarged) {
        toggleEnlarge();
        event.preventDefault();
        return;
      }
      if (scene) handleReset();
      return;
    }
    if (!scene) return;
    if (event.key === '+' || event.key === '=') scene.zoomBy(0.75);
    else if (event.key === '-' || event.key === '_') scene.zoomBy(1.33);
    else if (event.key === '0') handleReset();
    else return;
    event.preventDefault();
  };

  const summary = markerIds.length > 0
    ? `Highlighting ${markerIds.map((id, index) => `${index + 1}: ${nameOf(id)}`).join(', ')}. Zoom in to separate the parts.`
    : 'Interactive 3D blueprint. Drag to rotate, scroll or pinch to zoom.';

  return (
    <div
      ref={wrapRef}
      className={`bp-viewer ${isEnlarged ? 'is-enlarged' : ''}`}
      data-unavailable={contextLost ? 'true' : undefined}
      tabIndex={0}
      role="group"
      aria-label="Interactive 3D blueprint of the motorcycle"
      onKeyDown={handleKeyDown}
    >
      <div ref={mountRef} className="bp-stage" />

      {isEnlarged && (
        <>
          <div className="bp-hud-center-pill">
            <span className="bp-hud-center-dot" />
            <span className="bp-hud-center-tag">FULLSCREEN CAD BLUEPRINT</span>
            {selectedPartId && (
              <span className="bp-hud-center-part">· {nameOf(selectedPartId)}</span>
            )}
          </div>
          <button
            type="button"
            className="bp-fullscreen-exit-floating"
            onClick={toggleEnlarge}
            aria-label="Exit fullscreen mode"
            title="Exit fullscreen mode (Esc)"
          >
            <X size={15} aria-hidden="true" />
            <span>Exit Fullscreen</span>
            <kbd>ESC</kbd>
          </button>
        </>
      )}

      <div className="bp-hud bp-hud-tl" aria-hidden="true">
        <span>CAD_VIEW: ORBIT {isEnlarged ? '(FULLSCREEN)' : ''}</span>
        <span className="bp-hud-model">MODEL: {vehicleName ? `${vehicleName.toUpperCase()} · ` : ''}{modelCode}</span>
        <span className="bp-hud-warn">{activeSpec.label ? `${activeSpec.label} · ` : ''}STYLISED, NOT MANUFACTURER CAD</span>
      </div>
      <div ref={dimsRef} className="bp-dims" aria-hidden="true">
        {activeSpec.wheelbaseMm ? (
          <>
            <span>WHEELBASE {activeSpec.wheelbaseMm} mm</span>
            <span>SEAT {activeSpec.seatHeightMm} mm</span>
            <span>CLEARANCE {activeSpec.groundClearanceMm} mm</span>
          </>
        ) : (
          <span>DIMENSIONS: VERIFY AGAINST MANUFACTURER MANUAL</span>
        )}
      </div>
      {focusPart && (
        <div className={`bp-place is-${focusPart.placement}`} role="note" title={PLACEMENT_LEVELS[focusPart.placement]}>
          <b>{nameOf(focusPart.id)}</b>
          <span>
            {activeSpec.isHeroDocumented
              ? `Placement: ${focusPart.placement === 'manual' ? 'stated in Hero document' : focusPart.placement === 'inferred' ? 'inferred' : 'approximate, check the bike'}`
              : `Blueprint node · ${activeSpec.label || 'Platform CAD'}`}
          </span>
          <small>{activeSpec.isHeroDocumented ? focusPart.source : `${vehicleName || 'Model'} architectural layout in ${modelCode}`}</small>
        </div>
      )}
      <div className="bp-hud bp-hud-tr">
        <span aria-hidden="true">EXPLODE <b ref={explodeTextRef}>0%</b></span>
        <span className="bp-bar" aria-hidden="true"><i ref={explodeBarRef} /></span>
        <input
          ref={explodeSliderRef}
          type="range"
          min="0"
          max="100"
          step="1"
          defaultValue="0"
          className="bp-explode-slider"
          aria-label="Exploded view assembly separation percentage"
          title="Drag to separate or reassemble parts"
          onChange={(e) => {
            const pct = Number(e.target.value);
            setManualExplode(pct > 0);
            sceneRef.current?.setExplosion(pct / 100);
          }}
        />
        <span aria-hidden="true">PARTS: {PART_COUNT}</span>
      </div>

      <div className="bp-markers">
        {markerIds.map((id, index) => (
          <button
            key={id}
            ref={(el) => {
              if (el) markerEls.current.set(id, el);
              else markerEls.current.delete(id);
            }}
            type="button"
            className={`bp-marker ${index === 0 ? 'is-primary' : ''}`}
            style={{ visibility: 'hidden' }}
            aria-label={`${index + 1}. ${nameOf(id)}`}
            onClick={() => onSelectRef.current?.(id)}
          >
            <span className="bp-marker-dot">
              <span className="bp-marker-ring" aria-hidden="true" />
              <span className="bp-marker-num">{index + 1}</span>
            </span>
            <span className="bp-marker-label">{nameOf(id)}</span>
          </button>
        ))}
      </div>

      <div className="bp-bottom-bar">
        <p className={`bp-hint ${hoveredPartId ? 'is-hover' : ''}`} aria-hidden="true">
          {hoveredPartId
            ? `Hover: ${nameOf(hoveredPartId)} · Tap to inspect`
            : isEnlarged
              ? 'Drag orbit · Right-drag pan · Scroll/slider explode · Tap space to deselect · ESC exit'
              : 'Drag orbit · Right-drag pan · Scroll/slider explode · Tap space to deselect'}
        </p>
        <div className="bp-controls">
          <button type="button" className="bp-btn" onClick={() => sceneRef.current?.zoomBy(0.7)} aria-label="Zoom in and separate parts" title="Zoom in"><Plus size={16} aria-hidden="true" /></button>
          <button type="button" className="bp-btn" onClick={() => sceneRef.current?.zoomBy(1.4)} aria-label="Zoom out" title="Zoom out"><Minus size={16} aria-hidden="true" /></button>
          <button
            type="button"
            className={`bp-btn bp-btn-wide ${manualExplode ? 'is-active' : ''}`}
            onClick={toggleExplode}
            aria-pressed={manualExplode}
            title={manualExplode ? 'Reassemble 3D assembly' : 'Explode 3D assembly'}
          >
            <Layers size={14} aria-hidden="true" />
            <span>{manualExplode ? 'Assemble' : 'Explode'}</span>
          </button>
          <button type="button" className="bp-btn bp-btn-wide" onClick={handleReset} title="Reset camera, pan & reassemble (0)"><RotateCcw size={14} aria-hidden="true" /> Reset</button>
          <button
            type="button"
            className={`bp-btn bp-btn-wide bp-btn-enlarge ${isEnlarged ? 'is-active' : ''}`}
            onClick={toggleEnlarge}
            aria-label={isEnlarged ? 'Exit fullscreen view (Esc)' : 'Enlarge blueprint to full screen'}
            title={isEnlarged ? 'Exit fullscreen view (Esc)' : 'Enlarge blueprint to full screen'}
          >
            {isEnlarged ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            <span>{isEnlarged ? 'Minimize' : 'Enlarge'}</span>
          </button>
        </div>
      </div>
      <p className="bp-sr" aria-live="polite">{summary}</p>

      <div className="bp-fallback" role="status">
        <strong>{contextLost ? '3D WebGL context interrupted' : '3D view unavailable'}</strong>
        <span>
          {contextLost
            ? 'The browser paused the 3D GPU context. Switch tabs or reload the page to restore interactive rendering; part specifications and repair guides remain available.'
            : 'Your browser could not start WebGL. The photo and repair guide for this part are still available.'}
        </span>
      </div>
    </div>
  );
}
