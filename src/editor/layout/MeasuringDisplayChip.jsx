import { useMemo, useSyncExternalStore } from 'react';
import { MeshyPreviewScaleLegend } from '../meshy/meshyPreviewChrome.jsx';
import { buildPreviewScaleMarks } from '../meshy/previewScaleMarks.js';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { ViewportShowMenu } from '../viewport/ViewportShowMenu.jsx';
import { GridShowButton, GridSnapButton } from '../viewport/ViewportPaneChrome.jsx';
import {
  getMeasuringRigState,
  setShowGridVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/** Height-mark legend drawn on the display while Measuring is on. */
export function MeasuringDisplayLegend({ className = 'bb-measuring-display-legend' } = {}) {
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const { settings } = useEditorSettings();
  const marks = useMemo(
    () => buildPreviewScaleMarks(characterHeightOverridesFromSettings(settings)),
    [settings],
  );
  return (
    <MeshyPreviewScaleLegend
      visible={Boolean(rig.show)}
      marks={marks}
      className={className}
    />
  );
}

/**
 * Overlay Show menu + legend for 3D displays that do not use ViewportLayout pane chrome.
 * Parent must be `position: relative`. Extra chips go in `children`.
 * `showSet` lists only that window’s flags (`measuring`, `particles`, `meshy`, …).
 */
export function MeasuringStageChrome({ children = null, showSet = 'measuring' }) {
  const { gridSnap, toggleGridSnap, mode } = useEditor();
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  return (
    <div className="bb-measuring-stage-chrome">
      <div className="bb-measuring-stage-chrome__chips">
        {children}
        <ViewportShowMenu
          showSet={showSet}
          gridSnap={gridSnap}
          gridSnapDisabled={mode === 'play'}
          onToggleGridSnap={toggleGridSnap}
        />
        <GridShowButton
          showGrid={rig.showGrid !== false}
          disabled={mode === 'play'}
          onToggleShowGrid={() => setShowGridVisible(rig.showGrid === false)}
        />
        <GridSnapButton
          gridSnap={gridSnap}
          disabled={mode === 'play'}
          onToggleGridSnap={toggleGridSnap}
        />
      </div>
      <MeasuringDisplayLegend />
    </div>
  );
}
