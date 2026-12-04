import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorProvider, useEditor } from '../EditorContext.jsx';
import { SKY_SCENE_SOURCE, bareSkySceneName } from '../provider/levelSources.js';
import { skySceneExists } from '../../io/skySceneFileApi.js';
import { World } from '../../core/World.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { SceneOutliner } from '../layout/SceneOutliner.jsx';
import { DetailsPanel } from '../layout/DetailsPanel.jsx';
import { Viewport } from '../Viewport.jsx';
import { SKY_SCENE_VIEWPORT_SCOPE, ViewportScopeProvider } from '../viewport/viewportScope.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SkyboxToolBar } from './SkyboxToolBar.jsx';
import { SkySceneAssetList } from './SkySceneAssetList.jsx';

/**
 * Edits one sky scene file inside the Skybox workspace. It is a second EditorProvider, so its
 * world, history, grid and dirty state are separate from the outer level. It reads and writes
 * `public/assets/skyboxes/<name>.json` through the sky scene source, never the Levels folder.
 *
 * `onSceneSaved(name)` runs after each successful save, so the Skybox can link to the file.
 */
export function SkySceneEditor({ sceneName, onDirtyChange, onSceneSaved }) {
  // The save wrapper is built once; it reads the latest callback through a ref.
  const savedRef = useRef(onSceneSaved);
  useEffect(() => {
    savedRef.current = onSceneSaved;
  });
  const sceneSource = useMemo(() => ({
    ...SKY_SCENE_SOURCE,
    save: async (name, levelData) => {
      await SKY_SCENE_SOURCE.save(name, levelData);
      savedRef.current?.(bareSkySceneName(name));
    },
  }), []);

  return (
    <ViewportScopeProvider value={SKY_SCENE_VIEWPORT_SCOPE}>
      <EditorProvider levelSource={sceneSource} startupLevel={null} isSkyScene>
        <SkySceneEditorBody sceneName={sceneName} onDirtyChange={onDirtyChange} />
      </EditorProvider>
    </ViewportScopeProvider>
  );
}

function SkySceneEditorBody({ sceneName, onDirtyChange }) {
  const { loadLevel, applyLevelData, saveLevel, isDirty, world, notify } = useEditor();
  const { confirm } = useEditorDialogs();
  // Which list sits in the left column. Actors is the scene outliner; Assets is the drag source.
  const [sideTab, setSideTab] = useState('actors');
  // Latest functions behind refs, so the open effect runs once per scene name.
  const loadRef = useRef(loadLevel);
  const applyRef = useRef(applyLevelData);
  const notifyRef = useRef(notify);
  const confirmRef = useRef(confirm);
  const dirtyRef = useRef(Boolean(isDirty));
  useEffect(() => {
    loadRef.current = loadLevel;
    applyRef.current = applyLevelData;
    notifyRef.current = notify;
    confirmRef.current = confirm;
    dirtyRef.current = Boolean(isDirty);
  });

  useEffect(() => {
    if (!sceneName) return undefined;
    let cancelled = false;
    (async () => {
      try {
        if (await skySceneExists(sceneName)) {
          await loadRef.current(sceneName);
          return;
        }
        if (cancelled) return;
        // Replacing the open scene with a new one skips loadLevel's prompt, so ask here.
        if (dirtyRef.current) {
          const discard = await confirmRef.current('Discard unsaved sky scene changes?', {
            title: 'Unsaved sky scene',
            confirmLabel: 'Discard',
            cancelLabel: 'Stay',
          });
          if (!discard || cancelled) return;
        }
        // A Skybox that names a file not written yet starts an empty sky scene. Nothing is
        // written until Save sky scene. The empty-string baseline makes the new scene read as
        // unsaved (a null baseline would count as clean).
        applyRef.current(serializeLevel(new World({ name: bareSkySceneName(sceneName), schemaVersion: 2 })), {
          fileName: sceneName,
          session: { kind: 'project', readOnlyDisk: false, lessonId: null, displayName: sceneName },
          statusMessage: `New sky scene ${sceneName} (not saved yet)`,
          savedFingerprint: '',
        });
      } catch (err) {
        if (!cancelled) notifyRef.current(`Sky scene: ${err.message}`);
      }
    })();
    return () => { cancelled = true; };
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
      <SkyboxToolBar />
      <div className="bb-sky-scene-editor__body">
        <div className="bb-dock-panel bb-dock-panel--outliner bb-sky-scene-editor__outliner">
          <div className="bb-sky-scene-editor__side">
            <div className="bb-sky-scene-editor__tabs" role="group" aria-label="Sky scene side panel">
              <button
                type="button"
                className={`bb-btn${sideTab === 'actors' ? ' bb-btn--primary' : ''}`}
                aria-pressed={sideTab === 'actors'}
                onClick={() => setSideTab('actors')}
              >
                Actors
              </button>
              <button
                type="button"
                className={`bb-btn${sideTab === 'assets' ? ' bb-btn--primary' : ''}`}
                aria-pressed={sideTab === 'assets'}
                onClick={() => setSideTab('assets')}
              >
                Assets
              </button>
            </div>
            <div className="bb-sky-scene-editor__sidefill">
              {sideTab === 'actors' ? <SceneOutliner docked /> : <SkySceneAssetList />}
            </div>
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
