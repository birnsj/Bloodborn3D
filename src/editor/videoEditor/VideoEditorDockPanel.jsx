import { LazyVideoEditorWorkspace, LazyWorkspaceHost } from '../layout/lazyWorkspaces.jsx';

/** Movie Works as a Level / workspace tool-dock floating panel. */
export function VideoEditorDockPanel() {
  return (
    <div className="bb-dock-panel bb-dock-panel--video-editor">
      <div className="bb-dock-panel__fill">
        <LazyWorkspaceHost label="Movie Works">
          <LazyVideoEditorWorkspace />
        </LazyWorkspaceHost>
      </div>
    </div>
  );
}
