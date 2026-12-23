import { MeasuringRigBar } from '../layout/MeasuringRigBar.jsx';
import { LazyCharactersWorkspace, LazyWorkspaceHost } from '../layout/lazyWorkspaces.jsx';

/** Avatars as a Level / workspace tool-dock floating panel. */
export function CharactersEditorDockPanel() {
  return (
    <div className="bb-dock-panel bb-dock-panel--characters-editor">
      <div className="bb-dock-panel__fill">
        <MeasuringRigBar host="characters" />
        <LazyWorkspaceHost label="Avatars">
          <LazyCharactersWorkspace />
        </LazyWorkspaceHost>
      </div>
    </div>
  );
}
