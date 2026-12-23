import { useEffect, useRef } from 'react';
import {
  applyLegacyPlanarConversion,
  levelRemembersLegacyPlanarMigration,
  planLegacyPlanarConversion,
  rememberLegacyPlanarMigration,
  worldHasMigratedPlanarReflector,
} from './legacyPlanarConversion.js';

/** Wait for the runtime scene to build after a level loads before scanning it. */
const SCAN_DELAY_MS = 1800;

/**
 * Levels authored before Planar Reflector actors reflected through Reflective materials.
 * Once per level, turn those faces into explicit actors (undoable) so the level looks
 * the same without the material switch. The level then remembers that conversion, so
 * deleting the actors does not recreate them on the next load.
 */
export function useLegacyPlanarAutoConvert({
  levelName,
  world,
  runtimeRef,
  placeEnvironment,
  notify,
  setDirty,
  isPlay,
}) {
  const scannedRef = useRef(null);
  const latest = useRef({});
  useEffect(() => {
    latest.current = { world, runtimeRef, placeEnvironment, notify, setDirty, isPlay };
  });

  useEffect(() => {
    if (isPlay || !levelName || !world) return undefined;
    if (scannedRef.current === world) return undefined;
    const timer = setTimeout(() => {
      const {
        world: w,
        runtimeRef: rt,
        placeEnvironment: place,
        notify: say,
        setDirty: markDirty,
      } = latest.current;
      const scene = rt?.current?.sceneView?.scene;
      if (!scene || !w?.actors?.length || typeof place !== 'function') return;
      if (scannedRef.current === w) return;
      scannedRef.current = w;
      if (levelRemembersLegacyPlanarMigration(w)) return;
      const plan = planLegacyPlanarConversion(scene, w);
      const created = plan.items.length ? applyLegacyPlanarConversion(plan, place) : 0;
      if (created) {
        say?.(`Converted ${created} legacy Reflective floor${created === 1 ? '' : 's'} to Planar Reflector actors (Undo to revert)`, { dialog: false });
      }
      // Stamp after a conversion, and also when an earlier session already converted
      // the floors, so a later delete stays deleted once the level is saved.
      if (created > 0 || worldHasMigratedPlanarReflector(w)) {
        if (rememberLegacyPlanarMigration(w)) markDirty?.(true);
      }
    }, SCAN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [levelName, world, isPlay]);
}
