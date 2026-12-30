/**
 * Serialize a World to engine-neutral level JSON.
 * schemaVersion 2 adds parentId / visible / locked / prefab / Cell.
 * schemaVersion 3 is emitted only when the level contains a ConvexBrush (Phase 2F.0).
 * Optional `ambient` (scene fill color / intensity / playIntensity) is written when
 * present; older levels without it load with World defaults. No schema bump required.
 * Optional `scene` / `renderer` (Three.js look) and `postProcessing` are written the
 * same way (defaults when absent). v1 levels remain loadable.
 * Optional `cameraBookmarks` (editor Ctrl+1–9 poses) is written only when at least one
 * slot is set. No schema bump required.
 * Optional `play` (player controller + camera) defaults when absent. No schema bump.
 * Optional `legacyPlanarMigrated` is written only when true, after legacy Reflective
 * floors have been converted to Planar Reflector actors. No schema bump.
 * Optional `sockets` is written when the world has prefab sockets, so a saved
 * actor `parentId` can name a socket. Older editors refuse those parent ids
 * instead of dropping them. No schema bump.
 */

import {
  normalizeWorldAmbient,
  normalizeWorldScene,
  normalizeWorldRenderer,
  normalizeWorldPlay,
  normalizeAuthoringLayersState,
} from '../core/World.js';
import { normalizeOutlinerLayout } from '../core/outlinerLayout.js';
import { cameraBookmarksForSerialize } from '../core/cameraBookmarks.js';
import { normalizePostProcessing } from '../core/postprocessing/postProcessingState.js';
import { socketsForSerialize } from './levelSockets.js';

export const LEVEL_SCHEMA_VERSION = 3;
/** Oldest level schema the deserializer still accepts. */
export const MIN_SUPPORTED_LEVEL_SCHEMA_VERSION = 1;
/** Levels without ConvexBrush keep writing 2 so older builds re-save identically. */
export const LEVEL_SCHEMA_VERSION_WITHOUT_CONVEX = 2;

export function worldHasConvexBrush(world) {
  if (!world?.actors) return false;
  return world.actors.some((actor) => actor.getComponent?.('ConvexBrush'));
}

export function schemaVersionForWorld(world) {
  return worldHasConvexBrush(world)
    ? LEVEL_SCHEMA_VERSION
    : LEVEL_SCHEMA_VERSION_WITHOUT_CONVEX;
}

export function serializeLevel(world) {
  if (!world) {
    throw new Error('Cannot serialize null world');
  }
  const mapMode = world.mapMode === 'subtractive' ? 'subtractive' : 'additive';
  const data = {
    schemaVersion: schemaVersionForWorld(world),
    name: world.name ?? 'Untitled Level',
    mapMode,
    ambient: normalizeWorldAmbient(world.ambient),
    scene: normalizeWorldScene(world.scene),
    renderer: normalizeWorldRenderer(world.renderer),
    play: normalizeWorldPlay(world.play),
    postProcessing: normalizePostProcessing(world.postProcessing),
    authoringLayers: normalizeAuthoringLayersState(world.authoringLayers, { seedIfEmpty: true }),
    outliner: normalizeOutlinerLayout(world.outliner, world),
    actors: world.actors.map((actor) => actor.toJSON()),
  };
  const cameraBookmarks = cameraBookmarksForSerialize(world.cameraBookmarks);
  if (cameraBookmarks) data.cameraBookmarks = cameraBookmarks;
  if (world.legacyPlanarMigrated === true) data.legacyPlanarMigrated = true;
  const sockets = socketsForSerialize(world);
  if (sockets) data.sockets = sockets;
  return data;
}
