import { useEffect, useRef, useState } from 'react';
import { IconPlay } from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  PLAY_WINDOW_CUSTOM_ID,
  PLAY_WINDOW_FULL_ID,
  PLAY_WINDOW_MONITOR_ID,
  PLAY_WINDOW_PRESETS,
  clampPlayWindowSize,
  normalizePlayWindowPresetId,
  playWindowToolbarLabel,
  readMonitorPlaySize,
} from './playWindowPresets.js';

/**
 * Split control: Play + window size menu (aspect / resolution letterbox).
 */
export function PlayWindowMenu({
  isPlay = false,
  onPlay,
  settings,
  patchSettings,
}) {
  const { prompt } = useEditorDialogs();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  useOpenMenuScroll(open, menuRef);
  const presetId = normalizePlayWindowPresetId(settings?.playWindowPresetId);
  const sizeLabel = playWindowToolbarLabel(settings);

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

  const choosePreset = async (id) => {
    const nextId = normalizePlayWindowPresetId(id);
    if (nextId === PLAY_WINDOW_CUSTOM_ID) {
      const widthRaw = await prompt('Width (px)', {
        title: 'Custom Play Window',
        initialValue: String(settings?.playWindowCustomWidth || 1280),
      });
      if (widthRaw == null || !String(widthRaw).trim()) {
        setOpen(false);
        return;
      }
      const heightRaw = await prompt('Height (px)', {
        title: 'Custom Play Window',
        initialValue: String(settings?.playWindowCustomHeight || 720),
      });
      if (heightRaw == null || !String(heightRaw).trim()) {
        setOpen(false);
        return;
      }
      const size = clampPlayWindowSize(widthRaw, heightRaw);
      patchSettings?.({
        playWindowPresetId: PLAY_WINDOW_CUSTOM_ID,
        playWindowCustomWidth: size.width,
        playWindowCustomHeight: size.height,
      });
      setOpen(false);
      return;
    }
    patchSettings?.({ playWindowPresetId: nextId });
    setOpen(false);
  };

  return (
    <div className="bb-play-window" ref={rootRef}>
      <button
        type="button"
        className={`bb-btn bb-btn--play${isPlay ? ' is-active' : ''}`}
        disabled={isPlay}
        onClick={() => onPlay?.()}
        title={`Play in Editor (${sizeLabel})`}
        {...helpProps('toolbar.play', isPlay ? 'Already in Play mode.' : null)}
      >
        <IconPlay /> Play
      </button>
      <button
        type="button"
        className={`bb-btn bb-btn--play-window${open ? ' is-open' : ''}`}
        disabled={isPlay}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Play window size"
        onClick={() => setOpen((v) => !v)}
        {...helpProps('toolbar.playWindow', isPlay ? 'Unavailable during Play mode.' : null)}
      >
        <span className="bb-play-window__label">{sizeLabel}</span>
        <span className="bb-play-window__caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="bb-play-window__menu" role="menu" ref={menuRef}>
          <p className="bb-play-window__menu-hint">
            Fixed sizes keep that resolution. This monitor uses the native panel size
            (not DPI-scaled CSS). In Editor · Full fills the viewport.
          </p>
          {PLAY_WINDOW_PRESETS.map((preset) => {
            const checked = preset.id === presetId
              || (preset.id === PLAY_WINDOW_FULL_ID && presetId === PLAY_WINDOW_FULL_ID);
            let label = preset.label;
            if (preset.id === PLAY_WINDOW_CUSTOM_ID && presetId === PLAY_WINDOW_CUSTOM_ID) {
              label = `Custom · ${settings.playWindowCustomWidth}×${settings.playWindowCustomHeight}`;
            } else if (preset.id === PLAY_WINDOW_MONITOR_ID) {
              const monitor = readMonitorPlaySize();
              label = `This monitor · ${monitor.width}×${monitor.height}`;
            }
            return (
              <button
                key={preset.id}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                className={`bb-play-window__item${checked ? ' is-checked' : ''}`}
                onClick={() => { void choosePreset(preset.id); }}
              >
                <span className="bb-play-window__check" aria-hidden>
                  {checked ? '✓' : ''}
                </span>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
