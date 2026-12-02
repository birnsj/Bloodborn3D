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
  setShowCameraViewVisible,
  setShowRigVisible,
  setShowShadowVisible,
  setShowSkyRigVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/**
 * Toolbar under the workspace tabs.
 * Show Rig / Sky / ground / Measuring rig: Characters, Animation, and Meshy.
 * World / Local + Grid / Snap / Rot / Scale: same shared settings as the Level toolbar.
 * Controller dropdown: Characters only (replaces the left Controllers list).
 */
export function MeasuringRigBar() {
  const { layout } = useLayout();
  const ai = useSyncExternalStore(subscribeAiAssetsUi, getAiAssetsUiState, getAiAssetsUiState);
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);

  const showMeasuring = measuringRigBarVisible(layout.workspace, ai.selectedProviderId);
  const showControllers = layout.workspace === 'characters';
  // Meshy results have no ground disc to receive a shadow.
  const showShadow = layout.workspace === 'characters' || layout.workspace === 'animation';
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
      <label className="bb-toolbar-field" {...helpProps('characters.skyRig')}>
        <input
          type="checkbox"
          checked={rig.showSkyRig}
          onChange={(e) => setShowSkyRigVisible(e.target.checked)}
        />
        <span>Sky / ground</span>
      </label>
      {showShadow && (
        <label className="bb-toolbar-field" {...helpProps('characters.castShadows')}>
          <input
            type="checkbox"
            checked={rig.showShadow}
            onChange={(e) => setShowShadowVisible(e.target.checked)}
          />
          <span>Shadow</span>
        </label>
      )}
      {showControllers && (
        <label className="bb-toolbar-field" {...helpProps('characters.cameraView')}>
          <input
            type="checkbox"
            checked={rig.showCameraView}
            onChange={(e) => setShowCameraViewVisible(e.target.checked)}
          />
          <span>Camera view</span>
        </label>
      )}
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
