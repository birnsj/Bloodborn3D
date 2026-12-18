import { LensflareWorkspace } from './LensflareWorkspace.jsx';

/**
 * Lensflare Editor (Level / workspace tool-dock floating panel).
 * Same dock path as Materials / Particles / Skybox — wraps the shared editor body.
 */
export function LensflareEditorDockPanel({ api }) {
  return (
    <div className="bb-dock-panel bb-dock-panel--lensflare-editor">
      <div className="bb-dock-panel__fill bb-lensflare-editor-dock">
        <LensflareWorkspace api={api} />
      </div>
    </div>
  );
}
