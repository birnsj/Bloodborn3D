import { useMemo, useSyncExternalStore } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MeshyPreviewScaleLegend } from '../meshy/meshyPreviewChrome.jsx';
import { buildPreviewScaleMarks } from '../meshy/previewScaleMarks.js';
import { ControllersToolbarSelect } from '../characters/ControllersToolbarSelect.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { PreviewGridSettings } from '../PreviewGridSettings.jsx';
import { getAiAssetsUiState, subscribeAiAssetsUi } from '../aiAssets/aiAssetsUiStore.js';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import { useLayout } from './LayoutContext.jsx';
import {
  getToolEditorPresence,
  subscribeToolEditorPresence,
} from './toolEditorPresence.js';
import {
  getMeasuringRigState,
  measuringRigBarVisible,
  previewOverlayBarVisible,
  setMeasuringRigVisible,
  setClassicOrbitVisible,
  setShowCameraViewVisible,
  setShowGridVisible,
  setShowRigVisible,
  setShowWeightsVisible,
  setShowWireframeVisible,
  subscribeMeasuringRig,
} from './measuringRigStore.js';

/**
 * Toolbar under the workspace tabs.
 * Animation: Show Rig + Show Weights + Wireframe + Show Grid + Orbit + World/Local + Measuring rig (no Sky / Snap).
 * Characters: Show Rig + Show Weights + Wireframe + Sky, Orbit, Measuring rig, full grid/snap, Controllers.
 * Meshy / Tripo / Tripo Studio: Show Rig, Sky, Orbit, Measuring rig
 * (no Grid / Snap / Rot / Scale / World-Local — AI Results has no transform gizmo).
 * Characters / Animation: World / Local matches the Level toolbar (shared `gizmoSpace`).
 * Preview IK (Plant feet / hands / look-at) lives in the inspector Preview IK section.
 * Sky turns the Sky Box on and off. Ground and shadows stay on.
 * Orbit on = classic LMB orbit; off = Level-like camera (RMB look, Ctrl+orbit).
 */
export function MeasuringRigBar() {
  const { layout } = useLayout();
  const { settings } = useEditorSettings();
  const ai = useSyncExternalStore(subscribeAiAssetsUi, getAiAssetsUiState, getAiAssetsUiState);
  const rig = useSyncExternalStore(subscribeMeasuringRig, getMeasuringRigState, getMeasuringRigState);
  const skyPrefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs, getPreviewSkyPrefs);
  const presence = useSyncExternalStore(subscribeToolEditorPresence, getToolEditorPresence, getToolEditorPresence);
  const scaleMarks = useMemo(
    () => buildPreviewScaleMarks(characterHeightOverridesFromSettings(settings)),
    [settings],
  );

  const isAnimation = layout.workspace === 'animation' || Boolean(presence.animationEditor);
  const isCharacters = layout.workspace === 'characters' || Boolean(presence.charactersEditor);
  const isAi = layout.workspace === 'ai';
  const showWeightsToggle = isAnimation || isCharacters;
  const showMeasuring = measuringRigBarVisible(layout.workspace, ai.selectedProviderId, presence);
  const showControllers = isCharacters;
  const showGridSnap = !isAnimation && !isAi;
  const showGizmoSpace = !isAi;
  if (!previewOverlayBarVisible(layout.workspace, ai.selectedProviderId, presence)) return null;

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
      {showWeightsToggle && (
        <label className="bb-toolbar-field" {...helpProps('characters.showWeights')}>
          <input
            type="checkbox"
            checked={rig.showWeights}
            onChange={(e) => setShowWeightsVisible(e.target.checked)}
          />
          <span>Show Weights</span>
        </label>
      )}
      {showWeightsToggle && (
        <label className="bb-toolbar-field" {...helpProps('characters.showWireframe')}>
          <input
            type="checkbox"
            checked={rig.showWireframe}
            onChange={(e) => setShowWireframeVisible(e.target.checked)}
          />
          <span>Wireframe</span>
        </label>
      )}
      {isAnimation && (
        <label className="bb-toolbar-field" {...helpProps('characters.showGrid')}>
          <input
            type="checkbox"
            checked={rig.showGrid}
            onChange={(e) => setShowGridVisible(e.target.checked)}
          />
          <span>Show Grid</span>
        </label>
      )}
      <label className="bb-toolbar-field" {...helpProps('characters.classicOrbit')}>
        <input
          type="checkbox"
          checked={rig.classicOrbit}
          onChange={(e) => setClassicOrbitVisible(e.target.checked)}
        />
        <span>Orbit</span>
      </label>
      {!isAnimation && (
        <label className="bb-toolbar-field" {...helpProps('characters.skyRig')}>
          <input
            type="checkbox"
            checked={skyPrefs.skyOn}
            onChange={(e) => setPreviewSkyPrefs({ skyOn: e.target.checked })}
          />
          <span>Sky</span>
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
      {showGridSnap && (
        <PreviewGridSettings
          className="bb-preview-grid-settings bb-measuring-rig-bar__grid"
        />
      )}
      {showGizmoSpace && (
        <GizmoSpaceButtons className="bb-seg bb-measuring-rig-bar__space" />
      )}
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
          marks={scaleMarks}
          className="bb-meshy-preview__scale-legend bb-measuring-rig-bar__legend"
        />
      )}
    </div>
  );
}
