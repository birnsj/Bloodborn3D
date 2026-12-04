import { useEffect, useRef } from 'react';
import { EditorProvider, useEditor } from '../EditorContext.jsx';
import { SKY_SCENE_SOURCE } from '../provider/levelSources.js';
import { SceneOutliner } from '../layout/SceneOutliner.jsx';
import { DetailsPanel } from '../layout/DetailsPanel.jsx';
import { Viewport } from '../Viewport.jsx';

/**
 * Edits one sky scene file inside the Skybox workspace. It is a second EditorProvider, so its
 * world, history and dirty state are separate from the outer level. It reads and writes
 * `public/assets/skyboxes/<name>.json` through SKY_SCENE_SOURCE, never the Levels folder.
 */
export function SkySceneEditor({ sceneName, onDirtyChange }) {
  return (
    <EditorProvider levelSource={SKY_SCENE_SOURCE} startupLevel={null} playLocked>
      <SkySceneEditorBody sceneName={sceneName} onDirtyChange={onDirtyChange} />
    </EditorProvider>
  );
}

function SkySceneEditorBody({ sceneName, onDirtyChange }) {
  const { loadLevel, saveLevel, isDirty, world } = useEditor();
  // Keep the latest loader in a ref so the load runs once per scene name, not on every render.
  // Effects run in order, so the ref is current before the load effect reads it.
  const loadRef = useRef(loadLevel);
  useEffect(() => {
    loadRef.current = loadLevel;
  });

  useEffect(() => {
    if (!sceneName) return;
    void loadRef.current(sceneName);
  }, [sceneName]);

  useEffect(() => {
    onDirtyChange?.(Boolean(isDirty));
  }, [isDirty, onDirtyChange]);

  return (
    <div className="bb-sky-scene-editor">
      <div className="bb-sky-scene-editor__bar">
        <span className="bb-muted">Sky scene: {sceneName}</span>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!world || !isDirty}
          onClick={() => void saveLevel()}
        >
          Save sky scene
        </button>
      </div>
      <div className="bb-sky-scene-editor__body">
        <div className="bb-dock-panel bb-dock-panel--outliner bb-sky-scene-editor__outliner">
          <div className="bb-dock-panel__fill">
            <SceneOutliner docked />
          </div>
        </div>
        <div className="bb-dock-panel bb-dock-panel--viewport bb-sky-scene-editor__viewport">
          <div className="bb-viewport-dock-stack">
            <Viewport />
          </div>
        </div>
        <div className="bb-dock-panel bb-dock-panel--details bb-sky-scene-editor__details">
          <div className="bb-dock-panel__fill">
            <DetailsPanel docked />
          </div>
        </div>
      </div>
    </div>
  );
}
