import { useEffect, useRef, useState } from 'react';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';
import { ResetViewIcon } from '../../ui/ResetViewIcon.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ViewportShowMenu } from './ViewportShowMenu.jsx';
import {
  CAMERA_MODES,
  DISPLAY_MODES,
  LAYOUT_MODE_OPTIONS,
} from './viewportPrefs.js';

const CAMERA_OPTIONS = CAMERA_MODES.map((id) => ({
  id,
  label: ({
    perspective: 'Perspective',
    isometric: 'Isometric',
    top: 'Top',
    bottom: 'Bottom',
    front: 'Front',
    back: 'Back',
    left: 'Left',
    right: 'Right',
  })[id] || id,
}));

const DISPLAY_OPTIONS = DISPLAY_MODES.map((id) => ({
  id,
  label: ({
    lit: 'Lit',
    unlit: 'Unlit',
    untextured: 'Untextured',
    wireframe: 'Wireframe',
    'solid-edges': 'Solid+Edges',
  })[id] || id,
}));

/** Pane layout glyphs — separate boxes so 1 / 2 / 3 / 4 panes read at chip size. */
function LayoutGlyph({ mode }) {
  return (
    <svg className="bb-viewport-layout-glyph" viewBox="0 0 18 12" aria-hidden="true">
      {mode === 'single' && (
        <rect x="1" y="1" width="16" height="10" rx="1" />
      )}
      {mode === 'dual-h' && (
        <>
          <rect x="1" y="1" width="7.2" height="10" rx="0.8" />
          <rect x="9.8" y="1" width="7.2" height="10" rx="0.8" />
        </>
      )}
      {mode === 'dual-v' && (
        <>
          <rect x="1" y="1" width="16" height="4.4" rx="0.8" />
          <rect x="1" y="6.6" width="16" height="4.4" rx="0.8" />
        </>
      )}
      {mode === 'triple' && (
        <>
          <rect x="1" y="1" width="7.2" height="10" rx="0.8" />
          <rect x="9.8" y="1" width="7.2" height="4.4" rx="0.8" />
          <rect x="9.8" y="6.6" width="7.2" height="4.4" rx="0.8" />
        </>
      )}
      {mode === 'quad' && (
        <>
          <rect x="1" y="1" width="7.2" height="4.4" rx="0.8" />
          <rect x="9.8" y="1" width="7.2" height="4.4" rx="0.8" />
          <rect x="1" y="6.6" width="7.2" height="4.4" rx="0.8" />
          <rect x="9.8" y="6.6" width="7.2" height="4.4" rx="0.8" />
        </>
      )}
    </svg>
  );
}

function PaneChromeMenu({
  label,
  title,
  value,
  options,
  disabled = false,
  helpId = null,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const listRef = useRef(null);
  const current = options.find((o) => o.id === value) || options[0];
  useOpenMenuScroll(open, listRef);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className={`bb-viewport-pane-menu${open ? ' is-open' : ''}`} ref={ref}>
      <button
        type="button"
        className="bb-viewport-pane-chip"
        title={title}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        {...(helpId ? helpProps(helpId) : {})}
      >
        {label ? <span className="bb-viewport-pane-chip__label">{label}</span> : null}
        <span className="bb-viewport-pane-chip__value">{current?.label || value}</span>
        <span className="bb-viewport-pane-chip__caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <ul className="bb-viewport-pane-menu__list" role="menu" ref={listRef}>
          {options.map((opt) => {
            const checked = value === opt.id;
            return (
              <li key={opt.id} role="none">
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  className={`bb-viewport-pane-menu__item${checked ? ' is-checked' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange?.(opt.id);
                    setOpen(false);
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  {checked ? `✓ ${opt.label}` : opt.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function LayoutModeMenu({ layoutMode, maximized, onLayoutMode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = LAYOUT_MODE_OPTIONS.find((m) => m.id === layoutMode) || LAYOUT_MODE_OPTIONS[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className={`bb-viewport-pane-menu${open ? ' is-open' : ''}`} ref={ref}>
      <button
        type="button"
        className="bb-viewport-pane-chip bb-viewport-layout-chip"
        title={current.label}
        aria-label="Viewport layout"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        {...helpProps('viewport.layout')}
      >
        <LayoutGlyph mode={layoutMode} />
        <span className="bb-viewport-pane-chip__caret" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="bb-viewport-layout-menu" role="menu" aria-label="Viewport layout">
          {LAYOUT_MODE_OPTIONS.map((m) => {
            const active = layoutMode === m.id && !maximized;
            return (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                aria-label={m.label}
                title={m.label}
                className={`bb-viewport-layout-btn${active ? ' is-active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onLayoutMode?.(m.id);
                  setOpen(false);
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <LayoutGlyph mode={m.id} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MaximizePaneIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <rect
        x="1.5"
        y="1.5"
        width="7"
        height="7"
        rx="0.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}

/** Construction-grid mark for the pane grid visibility toggle. */
function GridIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <rect
        x="1.35"
        y="1.35"
        width="9.3"
        height="9.3"
        rx="0.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
      />
      <path
        d="M4.45 1.35v9.3M7.55 1.35v9.3M1.35 4.45h9.3M1.35 7.55h9.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  );
}

/** Magnet mark for the pane snap toggle. */
function SnapIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path
        d="M3.1 2.2h2.1v3.1a0.8 0.8 0 0 0 1.6 0V2.2h2.1v3.2a2.9 2.9 0 0 1-5.8 0V2.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      <path d="M3.1 2.2h2.1v1.5H3.1zm3.7 0h2.1v1.5H6.8z" fill="currentColor" />
    </svg>
  );
}

export function GridShowButton({
  showGrid = true,
  disabled = false,
  onToggleShowGrid,
}) {
  const on = showGrid !== false;
  return (
    <button
      type="button"
      className={`bb-viewport-pane-grid${on ? ' is-on' : ''}`}
      title={on ? 'Hide grid' : 'Show grid'}
      aria-label="Grid"
      aria-pressed={on}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        onToggleShowGrid?.();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...helpProps('viewport.showGrid')}
    >
      <GridIcon />
    </button>
  );
}

export function GridSnapButton({
  gridSnap = true,
  disabled = false,
  onToggleGridSnap,
}) {
  const on = gridSnap !== false;
  return (
    <button
      type="button"
      className={`bb-viewport-pane-grid-snap${on ? ' is-on' : ''}`}
      title={on ? 'Grid snap on' : 'Grid snap off'}
      aria-label="Grid snap"
      aria-pressed={on}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (disabled) return;
        onToggleGridSnap?.();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...helpProps('toolbar.gridSnap')}
    >
      <SnapIcon />
    </button>
  );
}


export function ViewportPaneChrome({
  pane,
  active,
  maximized,
  layoutMode,
  /**
   * Preview hosts (Characters / Animation / Skybox / Meshy): Cam, View, layout splits,
   * Grid, Snap, and Reset. Show lists only that window’s flags — Level helper rows stay off these hosts.
   */
  layoutOnly = false,
  /** Show set for Avatars / Motion Shop / Meshy results: `characters` | `animation` | `meshy`. */
  previewChips = null,
  /** Construction grid visibility for this pane. Starts on. */
  showGrid = true,
  /** Shared grid snap. Displays start with this on. */
  gridSnap = true,
  gridSnapDisabled = false,
  onCameraMode,
  onDisplayMode,
  onToggleShowFlag,
  onToggleShowGrid,
  onLayoutMode,
  onToggleGridSnap,
  onResetCamera,
  onToggleMaximize,
}) {
  const canMaximize = layoutMode !== 'single' && !maximized;
  return (
    <>
      <div
        className={`bb-viewport-pane-chrome${active ? ' is-active' : ''}${layoutOnly ? ' bb-viewport-pane-chrome--layout-only' : ''}`}
        data-bb-tutorial="viewport.chrome"
      >
        <PaneChromeMenu
          label="Cam"
          title="Camera angle"
          value={pane.cameraMode}
          options={CAMERA_OPTIONS}
          helpId="viewport.camera"
          onChange={onCameraMode}
        />
        <PaneChromeMenu
          label="View"
          title="Display mode"
          value={pane.displayMode}
          options={DISPLAY_OPTIONS}
          helpId="viewport.display"
          onChange={onDisplayMode}
        />
        <ViewportShowMenu
          pane={pane}
          onToggle={onToggleShowFlag}
          showSet={layoutOnly ? (previewChips || 'measuring') : 'level'}
          gridSnap={gridSnap}
          gridSnapDisabled={gridSnapDisabled}
          onToggleGridSnap={onToggleGridSnap}
        />
        <div data-bb-tutorial="viewport.layout">
          <LayoutModeMenu
            layoutMode={layoutMode}
            maximized={maximized}
            onLayoutMode={onLayoutMode}
          />
        </div>
        <GridShowButton
          showGrid={showGrid}
          disabled={gridSnapDisabled}
          onToggleShowGrid={onToggleShowGrid}
        />
        <GridSnapButton
          gridSnap={gridSnap}
          disabled={gridSnapDisabled}
          onToggleGridSnap={onToggleGridSnap}
        />
        <button
          type="button"
          className="bb-viewport-pane-reset"
          title="Reset camera home and zoom"
          aria-label="Reset"
          onClick={(e) => {
            e.stopPropagation();
            onResetCamera?.();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          {...helpProps('viewport.reset')}
        >
          <ResetViewIcon />
        </button>
      </div>
      {canMaximize ? (
        <button
          type="button"
          className="bb-viewport-pane-maximize"
          title="Maximize this viewport"
          aria-label="Maximize"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMaximize?.();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          {...helpProps('viewport.maximize')}
        >
          <MaximizePaneIcon />
        </button>
      ) : null}
    </>
  );
}
