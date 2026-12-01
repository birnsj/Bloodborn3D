/**
 * Standalone player: loads a level JSON and plays it with the shared runtime, without the editor.
 * Reuses GameRuntime / SceneView / PhysicsWorld / createPlayController unchanged, so Play here behaves
 * the same as Play-in-Editor. Must never import from src/editor, src/ui or src/tutorials (see
 * architectureBoundaries.test.js).
 */
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { GameRuntime } from '../runtime/GameRuntime.js';
import { createStaticAssetResolver, defaultFetchJson } from './createStaticAssetResolver.js';
import { loadCharacterDoc } from './loadCharacter.js';
import { loadControllerDoc } from './loadController.js';

import { levelPublicUrl } from '../assets/levelAssets.js';

/** Level files are static under /assets/Levels/<name>.json. */
export function levelUrlFor(name) {
  return levelPublicUrl(name);
}

/**
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   levelName?: string,
 *   levelData?: object,
 *   fetchJson?: Function,
 * }} options
 * @returns {Promise<GameRuntime>} a runtime that is already in play mode
 */
export async function startPlayer({
  canvas,
  levelName = 'test-room',
  levelData = null,
  fetchJson = defaultFetchJson,
} = {}) {
  const [resolvedLevel, assets] = await Promise.all([
    levelData
      ? Promise.resolve(levelData)
      : fetchJson(levelUrlFor(levelName)),
    createStaticAssetResolver({ fetchJson }),
  ]);
  // Throws with a specific message for unsupported schema versions or invalid geometry.
  const world = deserializeLevel(resolvedLevel);

  const runtime = new GameRuntime({ canvas });
  runtime.resolveCharacter = (id) => loadCharacterDoc(id, fetchJson);
  runtime.resolveController = (id) => loadControllerDoc(id, fetchJson);
  // Resolver first: setAssetResolver re-syncs an existing world, so set it before the world.
  runtime.setAssetResolver(assets);
  runtime.setWorld(world);
  runtime.setSize(window.innerWidth, window.innerHeight);
  await runtime.play();
  return runtime;
}
