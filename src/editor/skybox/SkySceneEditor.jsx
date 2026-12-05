import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorProvider, useEditor } from '../EditorContext.jsx';
import { SKY_SCENE_SOURCE, bareSkySceneName } from '../provider/levelSources.js';
import { skySceneExists } from '../../io/skySceneFileApi.js';
import { World } from '../../core/World.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { SceneOutliner } from '../layout/SceneOutliner.jsx';
import { DetailsPanel } from '../layout/DetailsPanel.jsx';
import { ContentBrowser } from '../layout/ContentBrowser.jsx';
import { AssetViewer } from '../layout/AssetViewer.jsx';
import { Viewport } from '../Viewport.jsx';
import { SKY_SCENE_VIEWPORT_SCOPE, ViewportScopeProvider } from '../viewport/viewportScope.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SkyboxToolBar } from './SkyboxToolBar.jsx';
import {
  clampSkySceneLayout,
  loadSkySceneLayout,
  saveSkySceneLayout,
} from './skySceneLayout.js';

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
      // Awaited: the editor refreshes the registry right after this returns, and that refresh
      // must read the Skybox with its link already written.
      await savedRef.current?.(bareSkySceneName(name));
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

  const [layout, setLayout] = useState(() => loadSkySceneLayout());
  const dragRef = useRef(null);

  const patchLayout = (partial) => {
    setLayout((prev) => {
      const next = clampSkySceneLayout({ ...prev, ...partial });
      saveSkySceneLayout(next);
      return next;
    });
  };

  const beginSashDrag = (kind, event) => {
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      kind,
      startX: event.clientX,
      startY: event.clientY,
      leftWidth: layout.leftWidth,
      rightWidth: layout.rightWidth,
      assetsHeight: layout.assetsHeight,
      outlinerFrac: layout.outlinerFrac,
      rightColumnHeight: event.currentTarget.parentElement?.getBoundingClientRect?.()?.height || 400,
    };
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      if (d.kind === 'left') {
        patchLayout({ leftWidth: d.leftWidth + (e.clientX - d.startX) });
      } else if (d.kind === 'right') {
        patchLayout({ rightWidth: d.rightWidth - (e.clientX - d.startX) });
      } else if (d.kind === 'assets') {
        patchLayout({ assetsHeight: d.assetsHeight - (e.clientY - d.startY) });
      } else if (d.kind === 'outliner') {
        const dy = e.clientY - d.startY;
        const next = d.outlinerFrac + (dy / Math.max(1, d.rightColumnHeight));
        patchLayout({ outlinerFrac: next });
      }
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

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
      {/* Three columns: Content Browser | viewport over Asset Viewer | Outliner over Details.
          Drag the sashes to resize; sizes persist in localStorage. */}
      <div className="bb-sky-scene-editor__body">
        <div
          className="bb-sky-scene-editor__left"
          style={{ flexBasis: layout.leftWidth, width: layout.leftWidth }}
        >
          <ContentBrowser docked />
        </div>
        <div
          className="bb-sky-scene-editor__sash bb-sky-scene-editor__sash--col"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Content Browser"
          onPointerDown={(e) => beginSashDrag('left', e)}
        />
        <div className="bb-sky-scene-editor__centre">
          <div className="bb-dock-panel bb-dock-panel--viewport bb-sky-scene-editor__viewport">
            <div className="bb-viewport-dock-stack">
              <Viewport />
            </div>
          </div>
          <div
            className="bb-sky-scene-editor__sash bb-sky-scene-editor__sash--row"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize Asset Viewer"
            onPointerDown={(e) => beginSashDrag('assets', e)}
          />
          <div
            className="bb-sky-scene-editor__assets"
            style={{ flexBasis: layout.assetsHeight, height: layout.assetsHeight }}
          >
            <AssetViewer docked />
          </div>
        </div>
        <div
          className="bb-sky-scene-editor__sash bb-sky-scene-editor__sash--col"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize Outliner column"
          onPointerDown={(e) => beginSashDrag('right', e)}
        />
        <div
          className="bb-sky-scene-editor__right"
          style={{ flexBasis: layout.rightWidth, width: layout.rightWidth }}
        >
          <div
            className="bb-dock-panel bb-dock-panel--outliner bb-sky-scene-editor__outliner"
            style={{ flex: `${layout.outlinerFrac} 1 0` }}
          >
            <div className="bb-dock-panel__fill">
              <SceneOutliner docked />
            </div>
          </div>
          <div
            className="bb-sky-scene-editor__sash bb-sky-scene-editor__sash--row"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize Outliner"
            onPointerDown={(e) => beginSashDrag('outliner', e)}
          />
          <div className="bb-dock-panel bb-dock-panel--details bb-sky-scene-editor__details">
            <div className="bb-dock-panel__fill">
              <DetailsPanel docked />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
