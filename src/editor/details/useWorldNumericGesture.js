import { useEditor } from '../EditorContext.jsx';
import { useSnapshotGesture } from './useSnapshotGesture.js';
import {
  normalizeWorldScene,
  normalizeWorldRenderer,
  normalizeWorldAmbient,
} from '../../core/World.js';

/**
 * Live-preview scrub with one undo entry per completed gesture.
 * @param {'scene'|'renderer'|'ambient'} kind
 */
export function useWorldNumericGesture(kind) {
  const {
    world,
    updateWorldScene,
    commitWorldSceneGesture,
    updateWorldRenderer,
    commitWorldRendererGesture,
    updateWorldAmbient,
    commitWorldAmbientGesture,
  } = useEditor();
  const update = kind === 'renderer' ? updateWorldRenderer
    : kind === 'ambient' ? updateWorldAmbient : updateWorldScene;
  const gesture = useSnapshotGesture({
    snapshot: () => {
      if (!world) return null;
      if (kind === 'renderer') return structuredClone(normalizeWorldRenderer(world.renderer));
      if (kind === 'ambient') return structuredClone(normalizeWorldAmbient(world.ambient));
      return structuredClone(normalizeWorldScene(world.scene));
    },
    commit: (before, label) => {
      if (kind === 'renderer') commitWorldRendererGesture?.(before, label);
      else if (kind === 'ambient') commitWorldAmbientGesture?.(before, label);
      else commitWorldSceneGesture?.(before, label);
    },
    restore: (before) => update?.(before, { undoable: false, replace: true }),
  });
  const live = (partial) => update?.(partial, { undoable: false });

  return { ...gesture, live };
}
