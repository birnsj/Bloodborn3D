import { useSyncExternalStore } from 'react';
import { ControllersToolbarSelect } from '../characters/ControllersToolbarSelect.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { PreviewGridSettings } from '../PreviewGridSettings.jsx';
import { getAiAssetsUiState, subscribeAiAssetsUi } from '../aiAssets/aiAssetsUiStore.js';
import { useLayout } from './LayoutContext.jsx';
import {
  getToolEditorPresence,
  subscribeToolEditorPresence,
} from './toolEditorPresence.js';
import { previewOverlayBarVisible } from './measuringRigStore.js';

/**
 * Toolbar under the workspace tabs.
 * Avatars: grid / snap / rot / scale, Controllers, World/Local when Level toolbar is hidden.
 * Motion Shop: World/Local when Level toolbar is hidden.
 * Display overlays (Rig / Weights / Grid / Orbit / Sky / Camera / Measuring) are chips on the preview.
 * AI Results has no bar — those chips live on the Meshy / Tripo display.
 */
export function MeasuringRigBar() {
  const { layout } = useLayout();
  const ai = useSyncExternalStore(subscribeAiAssetsUi, getAiAssetsUiState, getAiAssetsUiState);
  const presence = useSyncExternalStore(subscribeToolEditorPresence, getToolEditorPresence, getToolEditorPresence);

  const isAnimation = layout.workspace === 'animation' || Boolean(presence.animationEditor);
  const isCharacters = layout.workspace === 'characters' || Boolean(presence.charactersEditor);
  const showControllers = isCharacters;
  const showGridSnap = isCharacters;
  const showGizmoSpace = (isCharacters || isAnimation) && layout.workspace !== 'level';
  if (!previewOverlayBarVisible(layout.workspace, ai.selectedProviderId, presence)) return null;
  if (!showGridSnap && !showGizmoSpace && !showControllers) return null;

  return (
    <div className="bb-measuring-rig-bar" role="toolbar" aria-label="Preview overlays">
      {showGridSnap && (
        <PreviewGridSettings
          className="bb-preview-grid-settings bb-measuring-rig-bar__grid"
        />
      )}
      {showGizmoSpace && (
        <GizmoSpaceButtons className="bb-seg bb-measuring-rig-bar__space" />
      )}
      {showControllers && <ControllersToolbarSelect />}
    </div>
  );
}
