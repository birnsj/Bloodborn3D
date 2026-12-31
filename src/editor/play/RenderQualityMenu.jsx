import { useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';
import {
  DEFAULT_EDIT_QUALITY,
  DEFAULT_PLAY_QUALITY,
  RENDER_QUALITY_IDS,
  RENDER_QUALITY_PRESETS,
} from '../../core/renderQuality.js';
import {
  PREVIEW_QUALITY_CHANGED_EVENT,
  loadPreviewQuality,
  savePreviewQuality,
} from '../renderQualityPrefs.js';

/**
 * Top-bar dropdown for the editor's Preview quality (same setting as Level -> Rendering Settings).
 * Works during Play too: the preset is just a cap on what the renderer spends.
 * @param {{ runtimeRef?: { current: { setRenderQuality?: (id: string|null) => void }|null } }} props
 */
export function RenderQualityMenu({ runtimeRef }) {
  const [open, setOpen] = useState(false);
  const [quality, setQuality] = useState(() => loadPreviewQuality());
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  useOpenMenuScroll(open, menuRef);

  useEffect(() => {
    const onChanged = (event) => setQuality(event.detail ?? null);
    window.addEventListener(PREVIEW_QUALITY_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(PREVIEW_QUALITY_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (id) => {
    const saved = savePreviewQuality(id);
    runtimeRef?.current?.setRenderQuality?.(saved);
    setOpen(false);
  };

  const label = quality ? RENDER_QUALITY_PRESETS[quality].label : 'Auto';
  const autoLabel = `Auto (${RENDER_QUALITY_PRESETS[DEFAULT_EDIT_QUALITY].label} editing, ${RENDER_QUALITY_PRESETS[DEFAULT_PLAY_QUALITY].label} in Play)`;
  const options = [
    { id: null, label: autoLabel },
    ...RENDER_QUALITY_IDS.map((id) => ({ id, label: RENDER_QUALITY_PRESETS[id].label })),
  ];

  return (
    <div className="bb-toolbar-field bb-play-window" ref={rootRef}>
      <span>Quality</span>
      <button
        type="button"
        className={`bb-btn bb-btn--play-window bb-btn--quality${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Render quality: ${label}`}
        onClick={() => setOpen((v) => !v)}
        {...helpProps('toolbar.renderQuality')}
      >
        <span className="bb-play-window__label">{label}</span>
        <span className="bb-play-window__caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="bb-play-window__menu" role="menu" ref={menuRef}>
          <p className="bb-play-window__menu-hint">
            Preview quality for the viewport and Play. It caps cost only; the level is unchanged.
            Presets are listed under Level → Rendering Settings.
          </p>
          {options.map((option) => {
            const checked = (option.id ?? null) === (quality ?? null);
            return (
              <button
                key={option.id ?? 'auto'}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                className={`bb-play-window__item${checked ? ' is-checked' : ''}`}
                onClick={() => choose(option.id)}
              >
                <span className="bb-play-window__check" aria-hidden>{checked ? '✓' : ''}</span>
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
