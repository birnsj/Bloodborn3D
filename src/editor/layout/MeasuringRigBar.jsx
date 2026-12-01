import { useSyncExternalStore } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MeshyPreviewScaleLegend } from '../meshy/meshyPreviewChrome.jsx';
import { ControllersToolbarSelect } from '../characters/ControllersToolbarSelect.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { PreviewGridSettings } from '../PreviewGridSettings.jsx';
import { getAiAssetsUiState, subscribeAiAssetsUi } from '../aiAssets/aiAssetsUiStore.js';
import { useLayout } from './LayoutContext.jsx';
import {
  getMeasuringRigState,
  measuringRigBarVisible,
  previewOverlayBarVisible,
  setMeasuringRigVisible,
  setShowRigVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/**
 * Toolbar under the workspace tabs.
 * Show Rig: Characters, Animation, and Meshy.
 * Measuring rig: Animation and Meshy only.
 * World / Local + Grid / Snap / Rot / Scale: same shared settings as the Level toolbar.
 * Controller dropdown: Characters only (replaces the left Controllers list).
 */
export function MeasuringRigBar() {
  const { layout } = useLayout();
  const ai = useSyncExternalStore(subscribeAiAssetsUi, getAiAssetsUiState, getAiAssetsUiState);
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);

  const showMeasuring = measuringRigBarVisible(layout.workspace, ai.selectedProviderId);
  const showControllers = layout.workspace === 'characters';
  if (!previewOverlayBarVisible(layout.workspace, ai.selectedProviderId)) return null;

  return (
    <div className="bb-measuring-rig-bar" role="toolbar" aria-label="Preview overlays">
      <label className="bb-toolbar-field" {...helpProps('characters.showRig')}>
        <input
          type="checkbox"
          checked={rig.showRig}
          onChange={(e) => setShowRigVisible(e.target.checked)}
        />
        <span>Show Rig</span>
      </label>
      <PreviewGridSettings className="bb-preview-grid-settings bb-measuring-rig-bar__grid" />
      <GizmoSpaceButtons className="bb-seg bb-measuring-rig-bar__space" />
      {showControllers && <ControllersToolbarSelect />}
      {showMeasuring && (
        <label className="bb-toolbar-field" {...helpProps('measuringRig.toggle')}>
          <input
            type="checkbox"
            checked={rig.show}
            onChange={(e) => setMeasuringRigVisible(e.target.checked)}
          />
          <span>Measuring rig</span>
        </label>
      )}
      {showMeasuring && (
        <MeshyPreviewScaleLegend
          visible={rig.show}
          className="bb-meshy-preview__scale-legend bb-measuring-rig-bar__legend"
        />
      )}
    </div>
  );
}
