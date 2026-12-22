import { useEffect, useMemo, useRef } from 'react';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { buildPreviewScaleMarks } from '../meshy/previewScaleMarks.js';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';

/**
 * Keep the Metrics height ruler on a Level / sky-scene SceneView while Measuring is on.
 * Marks are editor-only so Game View and Play hide them.
 * The Scene can appear after mount, and Strict Mode / runtime remounts replace it,
 * so this keeps watching scene identity instead of attaching once.
 * @param {() => import('three').Scene|null|undefined} getScene
 */
export function useViewportScaleMarks(getScene) {
  const { settings } = useEditorSettings();
  const marks = useMemo(
    () => buildPreviewScaleMarks(characterHeightOverridesFromSettings(settings)),
    [settings],
  );
  const marksRef = useRef(marks);
  const getSceneRef = useRef(getScene);

  useEffect(() => {
    marksRef.current = marks;
    getSceneRef.current = getScene;
  }, [marks, getScene]);

  useEffect(() => {
    let detach = null;
    let attachedScene = null;
    const syncScene = () => {
      const scene = getSceneRef.current?.() || null;
      if (scene === attachedScene) return;
      detach?.();
      detach = null;
      attachedScene = scene;
      if (!scene) return;
      detach = attachPreviewScaleMarks(scene, {
        editorOnly: true,
        getMarks: () => marksRef.current,
      });
    };
    syncScene();
    const timer = window.setInterval(syncScene, 50);
    return () => {
      window.clearInterval(timer);
      detach?.();
    };
  }, [marks]);
}
