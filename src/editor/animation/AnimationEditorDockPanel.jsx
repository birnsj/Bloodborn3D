import { MeasuringRigBar } from '../layout/MeasuringRigBar.jsx';
import { LazyAnimationWorkspace, LazyWorkspaceHost } from '../layout/lazyWorkspaces.jsx';

/** Motion Shop as a Level / workspace tool-dock floating panel. */
export function AnimationEditorDockPanel() {
  return (
    <div className="bb-dock-panel bb-dock-panel--animation-editor">
      <div className="bb-dock-panel__fill">
        <MeasuringRigBar host="animation" />
        <LazyWorkspaceHost label="Motion Shop">
          <LazyAnimationWorkspace />
        </LazyWorkspaceHost>
      </div>
    </div>
  );
}
