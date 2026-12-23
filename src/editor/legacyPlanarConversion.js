/**
 * Convert legacy material-driven planar reflections (Reflective + Planar Mix) into explicit
 * Planar Reflector actors.
 *
 * The plan reuses the runtime's own legacy picker on the built scene, so the converted
 * reflectors are exactly the faces that were reflecting before, with the opacity the old
 * material formula produced stored as the actor's Mix. Nothing here changes materials.
 */
import {
  MAX_PLANAR_REFLECTORS,
  PLANAR_OPACITY_SKIP,
  pickPlanarReflectiveSlabs,
  planarFacingUp,
  planarFloorMixOpacity,
} from '../runtime/planarFloorReflector.js';

/**
 * Legacy opacity below this is not worth a full scene re-render. Default materials all
 * defaulted to Reflective, so most levels hold dozens of faces at Mix 0.02-0.04.
 * Adaptation decision awaiting designer sign-off.
 */
export const MIGRATION_MIN_MIX = 0.05;

/**
 * @param {import('three').Object3D|null} scene built runtime scene
 * @param {{ actors?: Array<object> }|null} world
 * @param {{ maxCount?: number }} [options]
 * @returns {{
 *   items: Array<{ targetActorId: string, targetName: string, surfaceId: string|null, mix: number, position: {x:number,y:number,z:number} }>,
 *   skipped: Array<{ targetActorId: string|null, surfaceId: string|null, reason: string }>,
 * }}
 */
export function planLegacyPlanarConversion(
  scene,
  world,
  { maxCount = MAX_PLANAR_REFLECTORS, minMix = MIGRATION_MIN_MIX } = {},
) {
  const items = [];
  const skipped = [];
  let belowThreshold = 0;
  let overBudget = 0;
  if (!scene || !world?.actors) return { items, skipped, belowThreshold, overBudget, undersides: 0 };

  const actorsById = new Map(world.actors.map((a) => [a.id, a]));
  const bound = new Set();
  for (const actor of world.actors) {
    const env = actor.getComponent?.('Environment');
    if (env?.envType === 'planarReflector') {
      bound.add(`${env.targetActorId}|${env.surfaceId || ''}`);
    }
  }

  // Ask for every candidate: default materials produce dozens of faces at a Mix too low to
  // see, and those must not use up the budget ahead of the faces that actually reflected.
  const allSlabs = pickPlanarReflectiveSlabs(scene, Infinity, 256, null);
  // One reflector per (actor, surface): repeated meshes of the same face share one actor.
  const seen = new Set();
  const slabs = allSlabs.filter((slab) => {
    const key = `${slab.mesh?.userData?.actorId}|${slab.surfaceId || ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const upFaceActors = new Set(
    slabs.filter((s) => s.surfaceId === 'py').map((s) => s.mesh?.userData?.actorId),
  );
  let undersides = 0;
  for (const slab of slabs) {
    const actorId = slab.mesh?.userData?.actorId || null;
    const surfaceId = slab.surfaceId || null;
    // The bottom face of a slab whose top also reflects is its hidden underside.
    if (surfaceId === 'ny' && upFaceActors.has(actorId)) {
      undersides += 1;
      continue;
    }
    const target = actorId ? actorsById.get(actorId) : null;
    if (!target) {
      skipped.push({ targetActorId: actorId, surfaceId, reason: 'Surface does not belong to an actor' });
      continue;
    }
    if (bound.has(`${actorId}|${surfaceId || ''}`)) {
      skipped.push({ targetActorId: actorId, surfaceId, reason: 'Already has a Planar Reflector' });
      continue;
    }
    const mix = planarFloorMixOpacity(slab.material, planarFacingUp(slab.quaternion));
    if (!(mix >= Math.max(minMix, PLANAR_OPACITY_SKIP))) {
      belowThreshold += 1;
      continue;
    }
    if (items.length >= maxCount) {
      overBudget += 1;
      continue;
    }
    items.push({
      targetActorId: actorId,
      targetName: target.name || actorId,
      surfaceId,
      mix: Math.round(Math.min(1, mix) * 1000) / 1000,
      position: { ...target.transform.position },
    });
  }
  return { items, skipped, belowThreshold, overBudget, undersides };
}

/** Multi-line report for the dialog shown after converting. */
export function describeLegacyPlanarConversion(plan) {
  const n = plan.items.length;
  const s = plan.skipped.length;
  const low = plan.belowThreshold || 0;
  const over = plan.overBudget || 0;
  const under = plan.undersides || 0;
  if (!n && !s && !low && !over && !under) return 'No legacy Reflective floors need converting.';
  const lines = [`${n} Planar Reflector${n === 1 ? '' : 's'} created from Reflective surfaces.`];
  for (const item of plan.items) {
    lines.push(`  + ${item.targetName}${item.surfaceId ? ` (${item.surfaceId})` : ''}: Mix ${item.mix}`);
  }
  if (s) {
    lines.push(`${s} skipped:`);
    for (const row of plan.skipped) {
      lines.push(`  - ${row.targetActorId || 'unknown'}${row.surfaceId ? ` (${row.surfaceId})` : ''}: ${row.reason}`);
    }
  }
  if (low) {
    lines.push(`${low} more face${low === 1 ? '' : 's'} had a legacy Mix under ${MIGRATION_MIN_MIX} (barely visible) and were not converted.`);
  }
  if (under) {
    lines.push(`${under} down-facing underside${under === 1 ? '' : 's'} of reflective floors were not converted.`);
  }
  if (over) {
    lines.push(`${over} more face${over === 1 ? '' : 's'} exceeded the ${MAX_PLANAR_REFLECTORS}-reflector budget and were not converted.`);
  }
  return lines.join('\n');
}

/** True when this level has already recorded the one-time Reflective-floor conversion. */
export function levelRemembersLegacyPlanarMigration(world) {
  return world?.legacyPlanarMigrated === true;
}

/** True when the level already holds actors created by that conversion. */
export function worldHasMigratedPlanarReflector(world) {
  if (!world?.actors) return false;
  return world.actors.some((actor) => {
    const env = actor.getComponent?.('Environment');
    return env?.envType === 'planarReflector' && env.migrated === true;
  });
}

/**
 * Record that legacy planar conversion has run. Deleting the created actors later
 * must not bring them back on the next load.
 * @returns {boolean} true when the flag was newly set
 */
export function rememberLegacyPlanarMigration(world) {
  if (!world || world.legacyPlanarMigrated === true) return false;
  world.legacyPlanarMigrated = true;
  return true;
}

export function applyLegacyPlanarConversion(plan, placeEnvironment) {
  let created = 0;
  for (const item of plan.items) {
    const actor = placeEnvironment('planarReflector', item.position, {
      gridSnap: false,
      snapY: false,
      targetActorId: item.targetActorId,
      surfaceId: item.surfaceId,
      envFields: { planarMix: item.mix, migrated: true },
    });
    if (actor) created += 1;
  }
  return created;
}
