/**
 * Tracked first-open Results seeds for Meshy / Tripo / Tripo Studio.
 * Staging copies live under ignored `.*-staging/` dirs; these files stay in git.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const THREED_API_SEEDS_REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..',
);

export const THREED_API_SEED_DIR_REL = path.join(
  'public',
  'assets',
  'fixtures',
  '3d-api-seeds',
);

export const MESHY_SEED_JOB_ID = 'meshy-seed';
export const MESHY_SEED_GLB_NAME = 'meshy-goblin.glb';
export const MESHY_SEED_THUMB_NAME = 'meshy-goblin.png';

export const TRIPO_SEED_GLB_NAME = 'tripo-goblin.glb';
export const TRIPO_SEED_PREVIEW_NAME = 'tripo-goblin-preview.png';

export const TRIPO_MCP_SEED_JOB_ID = 'tripo-mcp-seed';
export const TRIPO_MCP_SEED_GLB_NAME = 'tripo-studio-goblin.glb';

export function threeDApiSeedAbsolute(fileName, projectRoot = THREED_API_SEEDS_REPO_ROOT) {
  return path.join(projectRoot, THREED_API_SEED_DIR_REL, fileName);
}

/**
 * @returns {Promise<boolean>} false when the tracked seed is missing from the checkout
 */
export async function copyTrackedSeedFile({
  fileName,
  destAbs,
  projectRoot = THREED_API_SEEDS_REPO_ROOT,
} = {}) {
  if (!fileName || !destAbs) return false;
  const src = threeDApiSeedAbsolute(fileName, projectRoot);
  try {
    await fs.access(src);
  } catch {
    return false;
  }
  await fs.mkdir(path.dirname(destAbs), { recursive: true });
  await fs.copyFile(src, destAbs);
  return true;
}
