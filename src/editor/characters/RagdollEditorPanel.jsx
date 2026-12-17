import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowChromeButtons } from '../../ui/WindowChromeButtons.jsx';
import { useFloatingWindowChrome } from '../../ui/useFloatingWindowChrome.js';
import {
  RAGDOLL_BUILD_OPTIONS,
  RAGDOLL_HEIGHT_OPTIONS,
  RAGDOLL_WEIGHT_OPTIONS,
  applyRagdollBodyPresets,
  normalizeRagdollBodyPresets,
  ragdollBodyPresetSummary,
} from '../../characters/ragdollBodyPresets.js';
import {
  listEditableRagdollJoints,
} from '../../runtime/ragdoll/ragdollJointCatalog.js';
import {
  lookupRagdollLinkTemplate,
  resolveRagdollLinkTemplate,
} from '../meshy/ragdollHumanTemplate.js';
import {
  RAGDOLL_EDITOR_SHADE_MODES,
  RAGDOLL_EDITOR_VIEW_ANGLES,
} from './ragdollEditorOrthoBlit.js';

const MIN_W = 560;
const MIN_H = 360;
const DEFAULT_W = 760;
const DEFAULT_H = 480;
const BAR_H = 32;
const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  const scaleRaw = app
    ? Number(getComputedStyle(app).getPropertyValue('--bb-ui-scale'))
    : 1;
  return Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
}

function toDeg(rad) {
  return Math.round((Number(rad) || 0) * RAD2DEG * 10) / 10;
}

function clampDeg(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(180, Math.max(-180, n));
}

/**
 * Floating Ragdoll Editor — Material Editor–style layout:
 * left collision viewport, right sidebar for body + joint controls.
 */
export function RagdollEditorPanel({
  open = false,
  onClose = null,
  ragdoll = null,
  heightMeters = null,
  selectedJointKey = null,
  onSelectJointKey = null,
  onChangeRagdoll = null,
  onChangeHeight = null,
  busy = false,
  limpActive = false,
  viewAngle = 'front',
  onViewAngleChange = null,
  shadeMode = 'textured',
  onShadeModeChange = null,
  showFloor = true,
  onShowFloorChange = null,
  onViewCanvasReady = null,
  overlapCount = 0,
}) {
  const panelRef = useRef(null);
  const viewCanvasRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const [pos, setPos] = useState(null);
  const [size, setSize] = useState({ w: DEFAULT_W, h: DEFAULT_H });
  const getHostEl = useCallback(
    () => panelRef.current?.offsetParent || panelRef.current?.parentElement,
    [],
  );
  const chrome = useFloatingWindowChrome({ getHostEl, minimizedHeight: BAR_H });

  useEffect(() => {
    if (!open) {
      onViewCanvasReady?.(null);
      return undefined;
    }
    const canvas = viewCanvasRef.current;
    onViewCanvasReady?.(canvas || null);
    return () => onViewCanvasReady?.(null);
  }, [open, onViewCanvasReady]);

  const joints = useMemo(() => listEditableRagdollJoints(), []);
  const bodyPresets = normalizeRagdollBodyPresets(ragdoll?.bodyPresets);
  const overrides = ragdoll?.jointOverrides && typeof ragdoll.jointOverrides === 'object'
    ? ragdoll.jointOverrides
    : {};

  const selected = useMemo(
    () => joints.find((j) => j.key === selectedJointKey) || null,
    [joints, selectedJointKey],
  );

  const effective = selected
    ? resolveRagdollLinkTemplate(selected.parentKey, selected.childKey, ragdoll)
    : null;
  const defaults = selected
    ? lookupRagdollLinkTemplate(selected.parentKey, selected.childKey)
    : null;

  useEffect(() => {
    if (!open || pos) return undefined;
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!host) return undefined;
    setPos({
      x: Math.max(8, host.clientWidth - size.w - 24),
      y: Math.max(8, 56),
    });
    return undefined;
  }, [open, pos, size.w]);

  if (!open) return null;

  const onBodyChange = (field, value) => {
    const applied = applyRagdollBodyPresets(ragdoll, { [field]: value });
    onChangeRagdoll?.(applied.ragdollPartial);
    if (field === 'height' && Number.isFinite(applied.heightMeters)) {
      onChangeHeight?.(applied.heightMeters);
    }
  };

  const setJointLimitsDeg = (minDeg, maxDeg) => {
    if (!selected) return;
    let lo = clampDeg(minDeg) * DEG2RAD;
    let hi = clampDeg(maxDeg) * DEG2RAD;
    if (lo > hi) {
      const t = lo;
      lo = hi;
      hi = t;
    }
    const next = { ...overrides, [selected.key]: { limitMin: lo, limitMax: hi } };
    onChangeRagdoll?.({ jointOverrides: next });
  };

  const resetJoint = () => {
    if (!selected) return;
    const next = { ...overrides };
    delete next[selected.key];
    onChangeRagdoll?.({ jointOverrides: next });
  };

  const onDragHandleDown = (event) => {
    if (event.button !== 0) return;
    if (!chrome.allowMove) return;
    if (event.target.closest('button')) return;
    event.preventDefault();
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!panel || !host) return;
    const scale = readUiScale(host);
    const hostRect = host.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const grabX = event.clientX - panelRect.left;
    const grabY = event.clientY - panelRect.top;
    const maxX = Math.max(8, host.clientWidth - panel.offsetWidth - 8);
    const maxY = Math.max(8, host.clientHeight - panel.offsetHeight - 8);
    dragRef.current = { grabX, grabY, hostRect, scale, maxX, maxY };
    const localPos = (clientX, clientY) => {
      const d = dragRef.current;
      if (!d) return { x: 8, y: 8 };
      const x = (clientX - d.hostRect.left - d.grabX) / d.scale;
      const y = (clientY - d.hostRect.top - d.grabY) / d.scale;
      return {
        x: Math.max(8, Math.min(d.maxX, x)),
        y: Math.max(8, Math.min(d.maxY, y)),
      };
    };
    setPos(localPos(event.clientX, event.clientY));
    const onMove = (ev) => setPos(localPos(ev.clientX, ev.clientY));
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onResizeCornerDown = (event) => {
    if (event.button !== 0 || !chrome.allowResize) return;
    event.preventDefault();
    event.stopPropagation();
    const panel = panelRef.current;
    const host = panel?.offsetParent;
    if (!panel || !host) return;
    const scale = readUiScale(host);
    const startW = size.w;
    const startH = size.h;
    const startX = event.clientX;
    const startY = event.clientY;
    const maxW = Math.max(MIN_W, host.clientWidth - (pos?.x ?? 8) - 8);
    const maxH = Math.max(MIN_H, host.clientHeight - (pos?.y ?? 8) - 8);
    resizeRef.current = { startW, startH, startX, startY, scale, maxW, maxH };
    const onMove = (ev) => {
      const r = resizeRef.current;
      if (!r) return;
      const dw = (ev.clientX - r.startX) / r.scale;
      const dh = (ev.clientY - r.startY) / r.scale;
      setSize({
        w: Math.max(MIN_W, Math.min(r.maxW, r.startW + dw)),
        h: Math.max(MIN_H, Math.min(r.maxH, r.startH + dh)),
      });
    };
    const onUp = () => {
      resizeRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const style = chrome.applyFrameStyle({
    position: 'absolute',
    zIndex: 40,
    left: pos ? `${pos.x}px` : undefined,
    top: pos ? `${pos.y}px` : undefined,
    right: pos ? 'auto' : '24px',
    bottom: pos ? 'auto' : undefined,
    width: `${size.w}px`,
    height: `${size.h}px`,
  });

  const minDeg = effective ? toDeg(effective.limitMin) : 0;
  const maxDeg = effective ? toDeg(effective.limitMax) : 0;
  const defMin = defaults ? toDeg(defaults.limitMin) : 0;
  const defMax = defaults ? toDeg(defaults.limitMax) : 0;
  const hasOverride = selected && Object.prototype.hasOwnProperty.call(overrides, selected.key);

  return (
    <div
      ref={panelRef}
      className={`bb-ragdoll-editor${chrome.frameClassName ? ` ${chrome.frameClassName}` : ''}`}
      style={style}
      role="dialog"
      aria-label="Ragdoll Editor"
    >
      <div className="bb-ragdoll-editor__bar" onPointerDown={onDragHandleDown}>
        <span className="bb-ragdoll-editor__title">Ragdoll Editor</span>
        <WindowChromeButtons
          className="bb-ragdoll-editor__chrome"
          closeTitle="Close Ragdoll Editor"
          {...chrome.chromeProps}
          onClose={() => onClose?.()}
          {...helpProps('characters.ragdollEdit')}
        />
      </div>

      <div className="bb-ragdoll-editor__body">
        <div className="bb-ragdoll-editor__viewport">
          <div className="bb-ragdoll-editor__shapes" role="toolbar" aria-label="Viewport controls">
            <div className="bb-seg" role="group" aria-label="View angle">
              {RAGDOLL_EDITOR_VIEW_ANGLES.map((angle) => (
                <button
                  key={angle.id}
                  type="button"
                  className={`bb-btn${viewAngle === angle.id ? ' bb-btn--active' : ''}`}
                  disabled={busy}
                  aria-pressed={viewAngle === angle.id}
                  title={`${angle.label} (then drag to orbit)`}
                  onClick={() => onViewAngleChange?.(angle.id)}
                  {...(angle.id === 'front' ? helpProps('characters.ragdollEditorView') : {})}
                >
                  {angle.label}
                </button>
              ))}
            </div>
            <label className="bb-ragdoll-editor__shade" {...helpProps('characters.ragdollEditorShade')}>
              <span className="bb-muted">Shade</span>
              <select
                disabled={busy}
                value={shadeMode}
                onChange={(e) => onShadeModeChange?.(e.target.value)}
                aria-label="Shade mode"
              >
                {RAGDOLL_EDITOR_SHADE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
            <label className="bb-ragdoll-editor__floor" {...helpProps('characters.ragdollEditorFloor')}>
              <input
                type="checkbox"
                disabled={busy}
                checked={showFloor !== false}
                onChange={(e) => onShowFloorChange?.(e.target.checked)}
              />
              <span>Floor</span>
            </label>
          </div>
          <div className="bb-ragdoll-editor__stage">
            <canvas
              ref={viewCanvasRef}
              className="bb-ragdoll-editor__canvas"
              width={480}
              height={360}
              aria-label="Ragdoll collision view — drag to orbit, scroll to zoom, right-drag to pan"
              title="Drag to orbit · Scroll to zoom · Right-drag to pan"
            />
          </div>
          <p
            className="bb-muted bb-ragdoll-editor__overlap"
            aria-live="polite"
            {...helpProps('characters.ragdollEditorOverlap')}
          >
            {limpActive ? 'Live limp' : 'Standing'}
            {' · '}
            {overlapCount > 0
              ? `${overlapCount} overlap${overlapCount === 1 ? '' : 's'}`
              : 'No overlaps'}
            {' · '}
            Drag orbit · Scroll zoom
          </p>
        </div>

        <div className="bb-ragdoll-editor__sidebar">
          <div className="bb-ragdoll-editor__sidebar-toolbar">
            <div className="bb-ragdoll-editor__name">
              {ragdollBodyPresetSummary(bodyPresets)}
              {Number.isFinite(heightMeters) ? ` · ${heightMeters.toFixed(2)} m` : ''}
            </div>
          </div>
          <div className="bb-ragdoll-editor__sidebar-body">
            <section className="bb-ragdoll-editor__section">
              <h3 className="bb-ragdoll-editor__heading">Character body</h3>
              <label className="bb-field" {...helpProps('characters.ragdollHeight')}>
                <span>Height</span>
                <select
                  disabled={busy}
                  value={bodyPresets.height}
                  onChange={(e) => onBodyChange('height', e.target.value)}
                >
                  {RAGDOLL_HEIGHT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </label>
              <label className="bb-field" {...helpProps('characters.ragdollBuild')}>
                <span>Build</span>
                <select
                  disabled={busy}
                  value={bodyPresets.build}
                  onChange={(e) => onBodyChange('build', e.target.value)}
                >
                  {RAGDOLL_BUILD_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </label>
              <label className="bb-field" {...helpProps('characters.ragdollWeight')}>
                <span>Weight</span>
                <select
                  disabled={busy}
                  value={bodyPresets.weight}
                  onChange={(e) => onBodyChange('weight', e.target.value)}
                >
                  {RAGDOLL_WEIGHT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </label>
            </section>

            <section className="bb-ragdoll-editor__section">
              <h3 className="bb-ragdoll-editor__heading">Joint limits</h3>
              <p className="bb-muted bb-ragdoll-editor__hint">
                Click a joint on the character, or pick from the list.
              </p>
              <label className="bb-field" {...helpProps('characters.ragdollJointList')}>
                <span>Joint</span>
                <select
                  disabled={busy}
                  value={selectedJointKey || ''}
                  onChange={(e) => {
                    const key = e.target.value || null;
                    onSelectJointKey?.(key);
                  }}
                >
                  <option value="">— Select —</option>
                  {joints.map((j) => (
                    <option key={j.key} value={j.key}>
                      {j.label}{Object.prototype.hasOwnProperty.call(overrides, j.key) ? ' •' : ''}
                    </option>
                  ))}
                </select>
              </label>

              {selected && effective ? (
                <>
                  <label className="bb-field" {...helpProps('characters.ragdollBendMin')}>
                    <span>Bend min (°)</span>
                    <input
                      type="number"
                      step={1}
                      disabled={busy}
                      value={minDeg}
                      onChange={(e) => setJointLimitsDeg(e.target.value, maxDeg)}
                    />
                  </label>
                  <input
                    className="bb-ragdoll-editor__range"
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    disabled={busy}
                    value={minDeg}
                    onChange={(e) => setJointLimitsDeg(e.target.value, maxDeg)}
                    aria-label="Bend min degrees"
                  />
                  <label className="bb-field" {...helpProps('characters.ragdollBendMax')}>
                    <span>Bend max (°)</span>
                    <input
                      type="number"
                      step={1}
                      disabled={busy}
                      value={maxDeg}
                      onChange={(e) => setJointLimitsDeg(minDeg, e.target.value)}
                    />
                  </label>
                  <input
                    className="bb-ragdoll-editor__range"
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    disabled={busy}
                    value={maxDeg}
                    onChange={(e) => setJointLimitsDeg(minDeg, e.target.value)}
                    aria-label="Bend max degrees"
                  />
                  <p className="bb-muted bb-ragdoll-editor__defaults">
                    Default {defMin}° … {defMax}°
                    {hasOverride ? ' (custom)' : ''}
                  </p>
                  <button
                    type="button"
                    className="bb-btn bb-btn--ghost"
                    disabled={busy || !hasOverride}
                    onClick={resetJoint}
                    {...helpProps('characters.ragdollResetJoint')}
                  >
                    Reset joint
                  </button>
                </>
              ) : null}

              <p className="bb-muted bb-ragdoll-editor__hint">
                Use Test ragdoll → Apply to feel the change.
              </p>
            </section>
          </div>
        </div>
      </div>

      {chrome.allowResize ? (
        <div
          className="bb-ragdoll-editor__resize bb-float-resize"
          role="separator"
          aria-orientation="both"
          aria-label="Resize Ragdoll Editor"
          title="Drag to resize"
          onPointerDown={onResizeCornerDown}
        />
      ) : null}
    </div>
  );
}
