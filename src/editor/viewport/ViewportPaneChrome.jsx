import { useEffect, useRef, useState } from 'react';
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
    textured: 'Textured',
    wireframe: 'Wireframe',
    'solid-edges': 'Solid+Edges',
  })[id] || id,
}));

/** Mini layout glyphs — filled boxes matching each pane arrangement. */
function LayoutGlyph({ mode }) {
  return (
    <svg className="bb-viewport-layout-glyph" viewBox="0 0 14 10" aria-hidden="true">
      {mode === 'single' && (
        <rect x="0.75" y="0.75" width="12.5" height="8.5" rx="0.6" />
      )}
      {mode === 'dual-h' && (
        <>
          <rect x="0.75" y="0.75" width="5.75" height="8.5" rx="0.5" />
          <rect x="7.5" y="0.75" width="5.75" height="8.5" rx="0.5" />
        </>
      )}
      {mode === 'dual-v' && (
        <>
          <rect x="0.75" y="0.75" width="12.5" height="3.75" rx="0.5" />
          <rect x="0.75" y="5.5" width="12.5" height="3.75" rx="0.5" />
        </>
      )}
      {mode === 'triple' && (
        <>
          <rect x="0.75" y="0.75" width="5.75" height="8.5" rx="0.5" />
          <rect x="7.5" y="0.75" width="5.75" height="3.75" rx="0.5" />
          <rect x="7.5" y="5.5" width="5.75" height="3.75" rx="0.5" />
        </>
      )}
      {mode === 'quad' && (
        <>
          <rect x="0.75" y="0.75" width="5.75" height="3.75" rx="0.5" />
          <rect x="7.5" y="0.75" width="5.75" height="3.75" rx="0.5" />
          <rect x="0.75" y="5.5" width="5.75" height="3.75" rx="0.5" />
          <rect x="7.5" y="5.5" width="5.75" height="3.75" rx="0.5" />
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
  const current = options.find((o) => o.id === value) || options[0];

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
        <ul className="bb-viewport-pane-menu__list" role="menu">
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

function LayoutModeButtons({ layoutMode, maximized, onLayoutMode }) {
  return (
    <div
      className="bb-viewport-layout-seg"
      title="Viewport layout"
      role="group"
      aria-label="Viewport layout"
      {...helpProps('viewport.layout')}
    >
      {LAYOUT_MODE_OPTIONS.map((m) => {
        const active = layoutMode === m.id && !maximized;
        return (
          <button
            key={m.id}
            type="button"
            className={`bb-viewport-layout-btn${active ? ' is-active' : ''}`}
            title={m.label}
            aria-pressed={active}
            onClick={(e) => {
              e.stopPropagation();
              onLayoutMode?.(m.id);
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <LayoutGlyph mode={m.id} />
          </button>
        );
      })}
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

export function ViewportPaneChrome({
  pane,
  active,
  maximized,
  layoutMode,
  /**
   * Preview hosts (Characters / Animation / Skybox / Meshy): Cam, View, layout splits,
   * and Reset. Show lists only that window’s flags — Level helper rows stay off these hosts.
   */
  layoutOnly = false,
  /** Show set for Avatars / Motion Shop / Meshy results: `characters` | `animation` | `meshy`. */
  previewChips = null,
  onCameraMode,
  onDisplayMode,
  onToggleShowFlag,
  onLayoutMode,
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
        />
        <div data-bb-tutorial="viewport.layout">
          <LayoutModeButtons
            layoutMode={layoutMode}
            maximized={maximized}
            onLayoutMode={onLayoutMode}
          />
        </div>
        <button
          type="button"
          className="bb-viewport-pane-chip bb-viewport-pane-chip--action"
          title="Reset camera home and zoom"
          onClick={(e) => {
            e.stopPropagation();
            onResetCamera?.();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          {...helpProps('viewport.reset')}
        >
          Reset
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
