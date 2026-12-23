import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from './EditorContext.jsx';
import {
  fetchGameSettings,
  saveGameSettings,
} from '../io/gameSettingsClient.js';
import {
  normalizeStartingMapRef,
  startingMapDisplayName,
} from '../core/gameSettings.js';
import {
  DEFAULT_PLAY_QUALITY,
  RENDER_QUALITY_IDS,
  RENDER_QUALITY_PRESETS,
  normalizeRenderQualityId,
} from '../core/renderQuality.js';
import { useDraggableDialog } from '../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../ui/WindowCloseButton.jsx';
import { helpProps } from '../ui/hoverHelp/helpProps.js';
import { AssetSelect } from './assets/AssetSelect.jsx';

/**
 * Project Game Settings — Starting Map for Launch Game / standalone player.html.
 */
export function GameSettingsDialog({ open, onClose }) {
  const { levels = [] } = useEditor();

  const [startingMap, setStartingMap] = useState('');
  const [savedStartingMap, setSavedStartingMap] = useState('');
  const [defaultQuality, setDefaultQuality] = useState('');
  const [savedDefaultQuality, setSavedDefaultQuality] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');

  const { dialogRef, headerDragProps } = useDraggableDialog(open);

  const levelOptions = useMemo(() => {
    const names = (Array.isArray(levels) ? levels : [])
      .map((name) => normalizeStartingMapRef(name))
      .filter(Boolean);
    return [...new Set(names)].sort((a, b) => a.localeCompare(b));
  }, [levels]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    (async () => {
      setBusy(true);
      try {
        const settings = await fetchGameSettings();
        if (cancelled) return;
        const ref = normalizeStartingMapRef(settings.startingMap) || '';
        setStartingMap(ref);
        setSavedStartingMap(ref);
        const quality = normalizeRenderQualityId(settings.defaultQuality) || '';
        setDefaultQuality(quality);
        setSavedDefaultQuality(quality);
        setError(null);
        setMessage('');
      } catch (err) {
        if (!cancelled) setError(err?.message || String(err));
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const dirty = normalizeStartingMapRef(startingMap) !== normalizeStartingMapRef(savedStartingMap)
    || defaultQuality !== savedDefaultQuality;

  const onSave = async () => {
    setBusy(true);
    setError(null);
    setMessage('');
    try {
      const next = await saveGameSettings({
        startingMap: startingMap ? normalizeStartingMapRef(startingMap) : null,
        defaultQuality: defaultQuality || null,
      });
      const ref = normalizeStartingMapRef(next.startingMap) || '';
      const quality = normalizeRenderQualityId(next.defaultQuality) || '';
      setStartingMap(ref);
      setSavedStartingMap(ref);
      setDefaultQuality(quality);
      setSavedDefaultQuality(quality);
      setMessage('Game Settings saved.');
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="bb-dialog-backdrop" role="presentation">
      <div
        className="bb-dialog bb-dialog--settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-game-settings-title"
        ref={dialogRef}
      >
        <div className="bb-dialog__header" {...headerDragProps}>
          <h2 id="bb-game-settings-title" className="bb-dialog__title">Game Settings</h2>
          <WindowCloseButton onClick={() => onClose?.()} />
        </div>
        <div className="bb-dialog__body">
          <p className="bb-settings__intro">
            Launch Game and <code>player.html</code> load the Starting Map from project
            settings, not the map open in the editor.
          </p>
          <label
            className="bb-settings__row"
            {...helpProps('gameSettings.startingMap')}
          >
            <span className="bb-settings__label">
              Starting Map
              <span className="bb-settings__hint">
                Saved maps in this project. Used by Launch Game and the standalone player.
              </span>
            </span>
            <span className="bb-settings__control">
              <AssetSelect
                className="bb-settings__select"
                value={startingMap}
                disabled={busy}
                assets={levelOptions.map((name) => ({
                  id: name,
                  name: startingMapDisplayName(name),
                  kind: 'level',
                }))}
                leading={[{ value: '', label: '— Not set —' }]}
                ariaLabel="Starting Map"
                onChange={setStartingMap}
              />
            </span>
          </label>
          <label
            className="bb-settings__row"
            {...helpProps('gameSettings.defaultQuality')}
          >
            <span className="bb-settings__label">
              Default Quality
              <span className="bb-settings__hint">
                Render quality for Launch Game and the standalone player.
                Level → Rendering Settings shows what each preset caps.
              </span>
            </span>
            <span className="bb-settings__control">
              <select
                className="bb-settings__select"
                value={defaultQuality}
                disabled={busy}
                onChange={(e) => setDefaultQuality(e.target.value)}
                aria-label="Default Quality"
              >
                <option value="">
                  {`Engine default (${RENDER_QUALITY_PRESETS[DEFAULT_PLAY_QUALITY].label})`}
                </option>
                {RENDER_QUALITY_IDS.map((id) => (
                  <option key={id} value={id}>{RENDER_QUALITY_PRESETS[id].label}</option>
                ))}
              </select>
            </span>
          </label>
          {startingMap
            && !levelOptions.includes(normalizeStartingMapRef(startingMap)) && (
            <p className="bb-settings__warn" role="status">
              Saved Starting Map &quot;{startingMapDisplayName(startingMap)}&quot; is missing
              from this project&apos;s maps. Choose another map or restore the file.
            </p>
          )}
          {error ? <p className="bb-settings__error" role="alert">{error}</p> : null}
          {message ? <p className="bb-settings__ok" role="status">{message}</p> : null}
        </div>
        <div className="bb-dialog__footer">
          <button type="button" className="bb-btn" disabled={busy} onClick={() => onClose?.()}>
            Close
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={busy || !dirty}
            onClick={() => { void onSave(); }}
          >
            Save
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
