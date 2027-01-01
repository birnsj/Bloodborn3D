/**
 * Standalone player: loads a level JSON and plays it with the shared runtime, without the editor.
 * Reuses GameRuntime / SceneView / PhysicsWorld / createPlayController unchanged, so Play here behaves
 * the same as Play-in-Editor. Must never import from src/editor, src/ui or src/tutorials (see
 * architectureBoundaries.test.js).
 */
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { GameRuntime } from '../runtime/GameRuntime.js';
import { ensureRapier } from '../runtime/PhysicsWorld.js';
import { createStaticAssetResolver, defaultFetchJson } from './createStaticAssetResolver.js';
import { loadCharacterDoc, loadCharacterPrefabDoc } from './loadCharacter.js';
import { loadAnimationDoc } from './loadAnimation.js';
import { loadControllerDoc } from './loadController.js';
import { resolvePlayerQuality } from './resolvePlayerQuality.js';
import {
  nextFrame,
  playerBootProgress,
  waitForLevelMeshes,
  waitForPlayActors,
} from './playerBootProgress.js';

import { levelPublicUrl } from '../assets/levelAssets.js';
import { levelPublicUrlCandidates } from '../assets/levelRoots.js';

/** Preferred static URL under Project/Engine Content/Levels. */
export function levelUrlFor(name) {
  return levelPublicUrl(name);
}

async function fetchLevelJson(levelName, fetchJson) {
  const urls = levelPublicUrlCandidates(levelName);
  let lastErr = null;
  for (const url of urls) {
    try {
      return await fetchJson(url);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`Failed to load level: ${levelName}`);
}

/**
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   levelName?: string,
 *   levelData?: object,
 *   fetchJson?: Function,
 *   quality?: string|null,
 *   holdForStart?: boolean, // keep the game frozen until runtime.setStartHold(false)
 * }} options
 * @returns {Promise<GameRuntime>} a runtime that is already in play mode
 */
export async function startPlayer({
  canvas,
  levelName = null,
  levelData = null,
  fetchJson = defaultFetchJson,
  quality,
  onProgress = null,
  holdForStart = false,
} = {}) {
  if (!levelData && (levelName == null || !String(levelName).trim())) {
    throw new Error('startPlayer requires levelName or levelData');
  }
  const report = (state) => {
    if (typeof onProgress === 'function') onProgress(playerBootProgress(state));
  };
  report({});
  // Rapier is a dynamic chunk now; start it together with the level fetch so it is not a waterfall.
  // A failure here is reported by physics.init() below, which awaits the same promise.
  const rapierReady = ensureRapier().catch(() => {});
  const [resolvedLevel, assets] = await Promise.all([
    levelData
      ? Promise.resolve(levelData)
      : fetchLevelJson(levelName, fetchJson),
    createStaticAssetResolver({ fetchJson }),
  ]);
  report({ assetsReady: true });
  // Throws with a specific message for unsupported schema versions or invalid geometry.
  const world = deserializeLevel(resolvedLevel);

  // An explicit quality (including null = engine default) wins; otherwise ?quality= or the
  // project's Default Quality from game-settings.json.
  const qualityId = quality === undefined ? await resolvePlayerQuality({ fetchJson }) : quality;
  const songId = world?.play?.songAssetId;
  const songUrl = songId ? assets.getAudioUrl?.(songId) : null;
  const songReady = songUrl && typeof fetch === 'function'
    ? fetch(songUrl).catch(() => {})
    : Promise.resolve();
  report({ assetsReady: true, levelReady: true });
  await nextFrame();
  const runtime = new GameRuntime({ canvas });
  runtime.setRenderQuality(qualityId);
  // Edit-only collision wireframes: don't build a second physics world the player never shows.
  runtime.sceneView.levelCollisionEnabled = false;
  runtime.resolveCharacter = (id) => loadCharacterDoc(id, fetchJson);
  runtime.sceneView.resolveCharacter = runtime.resolveCharacter;
  runtime.resolveCharacterPrefab = (id) => loadCharacterPrefabDoc(id, fetchJson);
  runtime.resolveAnimation = (id) => loadAnimationDoc(id, fetchJson);
  runtime.resolveController = (id) => loadControllerDoc(id, fetchJson);
  // Resolver first: setAssetResolver re-syncs an existing world, so set it before the world.
  runtime.setAssetResolver(assets);
  runtime.setWorld(world);
  runtime.setSize(window.innerWidth, window.innerHeight);
  report({ assetsReady: true, levelReady: true, worldReady: true });
  await Promise.all([
    rapierReady,
    songReady,
    waitForLevelMeshes(runtime.sceneView?.scene),
  ]);
  report({ assetsReady: true, levelReady: true, worldReady: true, meshesReady: true });
  await nextFrame();
  runtime.setStartHold(holdForStart);
  await runtime.play();
  await waitForPlayActors(runtime);
  report({
    assetsReady: true,
    levelReady: true,
    worldReady: true,
    meshesReady: true,
    playReady: true,
  });
  return runtime;
}
