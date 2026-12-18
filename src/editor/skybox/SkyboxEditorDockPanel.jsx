import { SkyboxWorkspace } from './SkyboxWorkspace.jsx';

/**
 * Skybox Editor (Level / workspace tool-dock floating panel).
 * Same dock path as Materials / Particles — wraps the shared Skybox editor body.
 */
export function SkyboxEditorDockPanel({ api }) {
  return (
    <div className="bb-dock-panel bb-dock-panel--skybox-editor">
      <div className="bb-dock-panel__fill bb-skybox-editor-dock">
        <SkyboxWorkspace api={api} />
      </div>
    </div>
  );
}
