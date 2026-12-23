import { ControllersToolbarSelect } from '../characters/ControllersToolbarSelect.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { PreviewGridSettings } from '../PreviewGridSettings.jsx';
import { useLayout } from './LayoutContext.jsx';

/**
 * Authoring bar at the top of an Avatars or Motion Shop window.
 * Avatars: grid / snap / rot / scale and Controllers.
 * World/Local only when the Level toolbar is hidden.
 * The main shell does not mount this bar.
 *
 * @param {{ host: 'characters' | 'animation' }} props
 */
export function MeasuringRigBar({ host }) {
  const { layout } = useLayout();
  const isCharacters = host === 'characters';
  const isAnimation = host === 'animation';
  const showControllers = isCharacters;
  const showGridSnap = isCharacters;
  const showGizmoSpace = (isCharacters || isAnimation) && layout.workspace !== 'level';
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
