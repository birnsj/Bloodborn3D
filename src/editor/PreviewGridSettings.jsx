import { useEditor } from './EditorContext.jsx';
import { useEditorSettings } from './EditorSettingsContext.jsx';
import {
  ROTATION_SNAP_INCREMENTS,
  SCALE_SNAP_INCREMENTS,
} from './editorSettingsPrefs.js';
import { helpProps } from '../ui/hoverHelp/helpProps.js';

/**
 * Same Grid / Snap / Rot / Scale controls as the Level toolbar and Edit → Settings → Grid.
 * Used on workspaces that hide the Level toolbar (Characters, Animation, …).
 * `gridOnly` keeps just the Grid size select (Animation bar).
 */
export function PreviewGridSettings({
  className = 'bb-preview-grid-settings',
  stacked = false,
  gridOnly = false,
}) {
  const {
    gridSize,
    setGridSize,
    gridSnap,
    setGridSnap,
    gridIncrements,
  } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  const rootClass = stacked && !String(className).includes('--stacked')
    ? `${className} bb-preview-grid-settings--stacked`
    : className;

  return (
    <div className={rootClass} role="group" aria-label="Grid settings">
      <label className="bb-field bb-field--row" {...helpProps('toolbar.grid')}>
        <span className="bb-muted">Grid</span>
        <select
          className="bb-select"
          value={gridSize}
          onChange={(e) => setGridSize(Number(e.target.value))}
        >
          {(gridIncrements || []).map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </label>
      {!gridOnly && (
        <label className="bb-field bb-field--row" {...helpProps('toolbar.rotationSnap')}>
          <span className="bb-muted">Rot</span>
          <select
            className="bb-select bb-select--snap"
            value={settings.rotationSnapDegrees}
            disabled={!gridSnap}
            onChange={(e) => patchSettings({ rotationSnapDegrees: Number(e.target.value) })}
          >
            {ROTATION_SNAP_INCREMENTS.map((n) => (
              <option key={n} value={n}>{n}°</option>
            ))}
          </select>
        </label>
      )}
      {!gridOnly && (
        <label className="bb-field bb-field--row" {...helpProps('toolbar.scaleSnap')}>
          <span className="bb-muted">Scale</span>
          <select
            className="bb-select bb-select--snap"
            value={settings.scaleSnapIncrement}
            disabled={!gridSnap}
            onChange={(e) => patchSettings({ scaleSnapIncrement: Number(e.target.value) })}
          >
            {SCALE_SNAP_INCREMENTS.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      {!gridOnly && (
        <label className="bb-field bb-field--row" {...helpProps('toolbar.gridSnap')}>
          <input
            type="checkbox"
            checked={gridSnap}
            onChange={(e) => setGridSnap(e.target.checked)}
          />
          <span className="bb-muted">Snap</span>
        </label>
      )}
    </div>
  );
}
