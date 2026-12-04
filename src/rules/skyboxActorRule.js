/**
 * Skybox actor rules (pure data, no React or Three.js).
 *
 * A level may hold at most one Skybox actor. Its asset overrides the level's
 * `scene.skyboxAssetId` while it has one; without an asset it changes nothing.
 * If a saved level holds more than one, all are kept in the data and the first in
 * actor order is used. Nothing is deleted on load.
 */

export const SKYBOX_ACTOR_ENV_TYPE = 'skybox';

/** True for an actor whose Environment component is a Skybox actor. */
export function isSkyboxActor(actor) {
  return actor?.getComponent?.('Environment')?.envType === SKYBOX_ACTOR_ENV_TYPE;
}

/** Every Skybox actor in the level, in actor order. */
export function skyboxActorsIn(world) {
  return (world?.actors || []).filter(isSkyboxActor);
}

/** The Skybox actor used for this level (first in actor order), or null. */
export function findSkyboxActor(world) {
  return skyboxActorsIn(world)[0] || null;
}

/** A second Skybox actor is refused. False when one already exists. */
export function canAddSkyboxActor(world) {
  return skyboxActorsIn(world).length === 0;
}

/**
 * What placing a Skybox with `assetId` (or none) does to this level:
 * 'create' (no actor yet), 'replace' (set the existing actor's asset), 'unchanged' (already set),
 * or 'refuse' (an actor exists and no asset was given, so there is nothing to set).
 */
export function skyboxPlacementAction(world, assetId = null) {
  const actor = findSkyboxActor(world);
  if (!actor) return 'create';
  if (!assetId) return 'refuse';
  return actor.getComponent('Environment').skyboxAssetId === assetId ? 'unchanged' : 'replace';
}

/** The asset id the Skybox actor sets, or null (no actor, or no asset chosen yet). */
export function activeSkyboxAssetId(world) {
  const actor = findSkyboxActor(world);
  return actor?.getComponent?.('Environment')?.skyboxAssetId || null;
}

/**
 * Scene passed to the runtime: the level scene with `skyboxAssetId` replaced by the Skybox
 * actor's asset. Returns `scene` unchanged when there is no actor asset, so the level's own
 * skybox settings still apply.
 */
export function withSkyboxActorOverride(scene, world) {
  const id = activeSkyboxAssetId(world);
  if (!id) return scene;
  return { ...scene, skyboxAssetId: id };
}

/** Logs (does not delete) when a loaded level holds more than one Skybox actor. */
export function warnIfMultipleSkyboxActors(world) {
  const count = skyboxActorsIn(world).length;
  if (count > 1) {
    console.warn(
      `[BloodBound] Level has ${count} Skybox actors; only the first in actor order is used.`,
    );
  }
}
