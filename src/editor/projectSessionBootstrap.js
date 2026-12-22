/**
 * After Create / Open Project: empty authored world with default Play controller
 * + starter lighting/sky. Does not run File → New Level (no spawn room, no disk write).
 */
import { World } from '../core/World.js';
import { DEFAULT_WORLD_PLAY, normalizeWorldPlay } from '../core/worldPlay.js';
import { DEFAULT_CONTROLLER_ASSET_ID } from '../assets/playControllerAssets.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { applyStarterSky, seedStarterLightingRig } from './starterLightingRig.js';
import { requestRevealAssetFolder } from './assets/revealAssetFolder.js';
import { resolveLastLoadedLevel } from './recentLevels.js';

/**
 * @param {{
 *   applyLevelData: Function,
 *   selectAsset?: (id: string) => void,
 *   gridSize?: number,
 *   statusMessage?: string,
 * }} opts
 */
export function bootstrapProjectEditorSession({
  applyLevelData,
  selectAsset,
  gridSize = 25,
  statusMessage = 'Ready',
} = {}) {
  const world = new World({
    name: 'Untitled',
    schemaVersion: 2,
    mapMode: 'additive',
    play: normalizeWorldPlay({
      ...DEFAULT_WORLD_PLAY,
      controller: 'firstPerson',
      controllerAssetId: DEFAULT_CONTROLLER_ASSET_ID,
    }),
  });
  applyStarterSky(world);
  seedStarterLightingRig(world, { gridSize });

  applyLevelData?.(serializeLevel(world), {
    fileName: 'untitled.json',
    session: {
      kind: 'project',
      readOnlyDisk: false,
      lessonId: null,
      displayName: 'untitled.json',
    },
    statusMessage,
  });

  selectAsset?.(DEFAULT_CONTROLLER_ASSET_ID);
  requestRevealAssetFolder(DEFAULT_CONTROLLER_ASSET_ID);
  return world;
}

/**
 * Restore the last game map that still exists in this project, otherwise boot
 * the empty starter session. Used by Create / Open Project and by editor startup.
 *
 * @param {{
 *   available?: string[],
 *   fallback?: string|null,
 *   loadLevel?: (name: string) => Promise<unknown>,
 *   applyLevelData?: Function,
 *   selectAsset?: (id: string) => void,
 *   gridSize?: number,
 *   statusMessage?: string,
 *   onLoadFailed?: (err: Error) => void,
 * }} opts
 * @returns {Promise<{ kind: 'loaded'|'bootstrap', name: string }>}
 */
export async function restoreOrBootstrapProjectSession({
  available = [],
  fallback = null,
  loadLevel,
  applyLevelData,
  selectAsset,
  gridSize = 25,
  statusMessage = 'Ready',
  onLoadFailed,
} = {}) {
  const last = resolveLastLoadedLevel(available, { fallback });
  if (last && loadLevel) {
    try {
      await loadLevel(last);
      return { kind: 'loaded', name: last };
    } catch (err) {
      onLoadFailed?.(err);
    }
  }
  bootstrapProjectEditorSession({
    applyLevelData,
    selectAsset,
    gridSize,
    statusMessage,
  });
  return { kind: 'bootstrap', name: 'untitled.json' };
}
