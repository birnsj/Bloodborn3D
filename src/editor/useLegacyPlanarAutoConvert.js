import { useEffect, useRef } from 'react';
import {
  applyLegacyPlanarConversion,
  planLegacyPlanarConversion,
} from './legacyPlanarConversion.js';

/** Wait for the runtime scene to build after a level loads before scanning it. */
const SCAN_DELAY_MS = 1800;

/**
 * Levels authored before Planar Reflector actors reflected through Reflective materials.
 * Once per level load in the editor, turn those faces into explicit actors (undoable) so
 * the level looks the same without the material switch.
 */
export function useLegacyPlanarAutoConvert({
  levelName,
  world,
  runtimeRef,
  placeEnvironment,
  notify,
  isPlay,
}) {
  const scannedRef = useRef(null);
  const latest = useRef({});
  useEffect(() => {
    latest.current = { world, runtimeRef, placeEnvironment, notify, isPlay };
  });

  useEffect(() => {
    if (isPlay || !levelName || scannedRef.current === levelName) return undefined;
    const timer = setTimeout(() => {
      const { world: w, runtimeRef: rt, placeEnvironment: place, notify: say } = latest.current;
      const scene = rt?.current?.sceneView?.scene;
      if (!scene || !w?.actors?.length || typeof place !== 'function') return;
      scannedRef.current = levelName;
      const plan = planLegacyPlanarConversion(scene, w);
      if (!plan.items.length) return;
      const created = applyLegacyPlanarConversion(plan, place);
      if (created) {
        say?.(`Converted ${created} legacy Reflective floor${created === 1 ? '' : 's'} to Planar Reflector actors (Undo to revert)`, { dialog: false });
      }
    }, SCAN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [levelName, isPlay]);
}
