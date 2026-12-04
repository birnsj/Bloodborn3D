/**
 * Places a Skybox actor inside the level's Environment folder (an Outliner folder, like the
 * Lighting Rig). Builds the actors only; the caller adds them through one undoable
 * AddActorsCommand, so folder and actor are a single undo step.
 */
import { createCellActor } from './cellFactory.js';
import { createEnvironmentActor } from './environmentFactory.js';

export const ENVIRONMENT_FOLDER_NAME = 'Environment';
export const ENVIRONMENT_FOLDER_TAG = 'environment-folder';

/** The level's Environment folder, or null when it has none yet. */
export function findEnvironmentFolder(world) {
  return world?.actors?.find((a) => a.tags?.includes?.(ENVIRONMENT_FOLDER_TAG)) || null;
}

/**
 * Actors are returned unserialized so the caller can stamp the authoring layer first.
 * @returns {{ folder: import('../core/Actor.js').Actor|null, actor: import('../core/Actor.js').Actor }}
 *   folder is null when the existing Environment folder is reused
 */
export function buildSkyboxActorPlacement(world, {
  position = { x: 0, y: 0, z: 0 },
  gridSize = 25,
  gridSnap = true,
  skyboxAssetId = null,
} = {}) {
  const existing = findEnvironmentFolder(world);
  let folder = existing;
  if (!folder) {
    folder = createCellActor({
      name: ENVIRONMENT_FOLDER_NAME,
      position: { x: 0, y: 0, z: 0 },
      gridSize,
      snapY: false,
    });
    folder.tags = [...new Set([...(folder.tags || []), ENVIRONMENT_FOLDER_TAG, 'outliner-folder'])];
  }

  const actor = createEnvironmentActor({
    envType: 'skybox',
    position,
    gridSize: gridSnap ? gridSize : 1,
    snapY: false,
    skyboxAssetId,
  });
  actor.parentId = folder.id;

  return { folder: existing ? null : folder, actor };
}
