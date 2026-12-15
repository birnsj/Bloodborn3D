import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { ROTATION_SNAP_INCREMENTS, SCALE_SNAP_INCREMENTS } from '../editorSettingsPrefs.js';
import { GRID_EXTENT_PRESETS } from '../../core/units.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * Grid and snap fields shared by the Level top bar and the Skybox top bar.
 * Both read the same global state (grid size, snap, rotation and scale snap), so a value
 * changed in one place is the value the other shows.
 */

export function GridSizeField({ disabled = false, disabledReason = null }) {
  const { gridSize, setGridSize, gridSnap, gridIncrements } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  const showGrid = settings.showGrid !== false;
  return (
    <label
      className="bb-toolbar-field"
      {...helpProps(
        'toolbar.grid',
        disabledReason,
        `Current setting: ${gridSize} editor units · grid ${showGrid ? 'shown' : 'hidden'} · snap ${gridSnap ? 'on' : 'off'}`,
      )}
    >
      <input
        type="checkbox"
        checked={showGrid}
        disabled={disabled}
        aria-label="Show grid"
        onChange={(e) => patchSettings({ showGrid: e.target.checked })}
      />
      <span>Grid</span>
      <select
        className="bb-select"
        value={gridSize}
        disabled={disabled}
        onChange={(e) => setGridSize(Number(e.target.value))}
      >
        {gridIncrements.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

/** How far the construction grid draws from the origin (meters). Level toolbar only. */
export function GridExtentField({ disabled = false, disabledReason = null }) {
  const { settings, patchSettings } = useEditorSettings();
  const extentEu = settings.gridExtentEditorUnits ?? GRID_EXTENT_PRESETS[0].eu;
  const current = GRID_EXTENT_PRESETS.find((p) => p.eu === extentEu) ?? GRID_EXTENT_PRESETS[0];
  return (
    <label
      className="bb-toolbar-field"
      {...helpProps(
        'toolbar.gridExtent',
        disabledReason,
        `Current: ${current.label}`,
      )}
    >
      <span>Extent</span>
      <select
        className="bb-select bb-select--snap"
        value={String(extentEu)}
        disabled={disabled}
        aria-label="Grid extent"
        onChange={(e) => patchSettings({ gridExtentEditorUnits: Number(e.target.value) })}
      >
        {GRID_EXTENT_PRESETS.map((p) => (
          <option key={p.eu} value={p.eu}>{p.label}</option>
        ))}
      </select>
    </label>
  );
}

export function RotationSnapField({ disabled = false, disabledReason = null }) {
  const { gridSnap } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  return (
    <label
      className="bb-toolbar-field"
      {...helpProps(
        'toolbar.rotationSnap',
        disabledReason,
        `Current: ${settings.rotationSnapDegrees}°`,
      )}
    >
      <span>Rot</span>
      <select
        className="bb-select bb-select--snap"
        value={settings.rotationSnapDegrees}
        disabled={disabled || !gridSnap}
        onChange={(e) => patchSettings({ rotationSnapDegrees: Number(e.target.value) })}
      >
        {ROTATION_SNAP_INCREMENTS.map((n) => (
          <option key={n} value={n}>{n}°</option>
        ))}
      </select>
    </label>
  );
}

export function ScaleSnapField({ disabled = false, disabledReason = null }) {
  const { gridSnap } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  return (
    <label
      className="bb-toolbar-field"
      {...helpProps(
        'toolbar.scaleSnap',
        disabledReason,
        `Current: ${settings.scaleSnapIncrement}`,
      )}
    >
      <span>Scale</span>
      <select
        className="bb-select bb-select--snap"
        value={settings.scaleSnapIncrement}
        disabled={disabled || !gridSnap}
        onChange={(e) => patchSettings({ scaleSnapIncrement: Number(e.target.value) })}
      >
        {SCALE_SNAP_INCREMENTS.map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

export function SnapToggleField({ disabled = false, disabledReason = null }) {
  const { gridSnap, setGridSnap } = useEditor();
  return (
    <label
      className="bb-toolbar-field"
      {...helpProps('toolbar.gridSnap', disabledReason)}
    >
      <input
        type="checkbox"
        checked={gridSnap}
        disabled={disabled}
        onChange={(e) => setGridSnap(e.target.checked)}
      />
      <span>Snap</span>
    </label>
  );
}
