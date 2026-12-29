import { useEffect, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import {
  countPendingLevelMeshes,
  editorBootProgress,
  levelMeshesReady,
} from '../boot/editorBootProgress.js';

/**
 * Covers the editor until the open session is ready. The shell stays mounted underneath
 * so the viewport can attach and build the level while the bar is visible.
 */
export function EditorBootOverlay() {
  const { assetsReady } = useAssetBrowser();
  const { startupReady, world, runtimeRef } = useEditor();
  const { layout } = useLayout();
  const [meshesReady, setMeshesReady] = useState(false);
  const [worldReady, setWorldReady] = useState(false);
  // Startup only. A later level open must not cover the editor again.
  const [released, setReleased] = useState(false);

  const levelReady = !!startupReady;
  // A failed startup can leave no world. Do not trap the editor behind the bar.
  const startupFailed = levelReady && !world;
  // The viewport mounts only in the Level workspace. Other workspaces never build the world.
  const viewportExpected = layout.workspace === 'level';

  useEffect(() => {
    if (released || !levelReady || !world) return undefined;
    let frame = 0;
    let worldReadyAt = 0;
    const tick = () => {
      const runtime = runtimeRef.current;
      // A closed viewport disposes the runtime and never builds this world.
      if (!viewportExpected || runtime?._disposed) {
        setWorldReady(true);
        setMeshesReady(true);
        setReleased(true);
        return;
      }
      const synced = !!(runtime && runtime.world === world);
      if (synced && !worldReadyAt) worldReadyAt = performance.now();
      setWorldReady((prev) => (prev === synced ? prev : synced));
      const pending = synced ? countPendingLevelMeshes(runtime.sceneView?.scene) : 1;
      const ready = levelMeshesReady({
        worldReady: synced,
        pendingMeshes: pending,
        waitedMs: worldReadyAt ? performance.now() - worldReadyAt : 0,
      });
      setMeshesReady((prev) => (prev === ready ? prev : ready));
      if (ready) setReleased(true);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [released, levelReady, world, runtimeRef, viewportExpected]);

  const progress = editorBootProgress({
    assetsReady,
    levelReady,
    worldReady: startupFailed || worldReady,
    meshesReady: startupFailed || meshesReady,
  });
  if (released || progress.ready) return null;

  const percent = Math.round(progress.fraction * 100);
  return (
    <div className="bb-editor-boot" role="status" aria-live="polite" aria-busy="true">
      <div className="bb-editor-boot__panel">
        <p className="bb-editor-boot__title">Loading Grid Works</p>
        <p className="bb-editor-boot__label">{progress.label}</p>
        <div
          className="bb-editor-boot__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="bb-editor-boot__fill" style={{ width: `${percent}%` }} />
        </div>
      </div>
    </div>
  );
}
