import { useEffect, useMemo, useRef } from 'react';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { buildPreviewScaleMarks } from '../meshy/previewScaleMarks.js';
import { attachPreviewScaleMarks } from '../preview/previewScaleMarksHost.js';

/**
 * Keep the Metrics height ruler on a Level / sky-scene SceneView while Measuring is on.
 * Marks are editor-only so Game View and Play hide them.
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
    let timer = 0;
    const tryAttach = () => {
      const scene = getSceneRef.current?.();
      if (!scene) return false;
      detach?.();
      detach = attachPreviewScaleMarks(scene, {
        editorOnly: true,
        getMarks: () => marksRef.current,
      });
      return true;
    };
    if (!tryAttach()) {
      timer = window.setInterval(() => {
        if (tryAttach()) {
          window.clearInterval(timer);
          timer = 0;
        }
      }, 50);
    }
    return () => {
      if (timer) window.clearInterval(timer);
      detach?.();
    };
  }, [marks]);
}
