/**
 * Read-only Line Producer scan of the active project's asset registry.
 * Eligibility uses registry paths and folders. Asset kind alone does not decide ownership.
 */
import { isHiddenAssetRelPath, toPosixRel } from './assetDiskLayout.js';
import { isBuiltinControllerAssetId } from './playControllerAssets.js';
import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  isUnderEngineContent,
} from './projectEngineContent.js';

export const LINE_PRODUCER_KINDS = Object.freeze([
  'texture',
  'mesh',
  'material',
  'prefab',
  'audio',
  'video',
  'particle',
]);

const KIND_SET = new Set(LINE_PRODUCER_KINDS);

export const LINE_PRODUCER_KIND_LABELS = Object.freeze({
  texture: 'Texture',
  mesh: 'Mesh',
  material: 'Material',
  prefab: 'Prefab',
  audio: 'Audio',
  video: 'Video',
  particle: 'Particle',
});

function underRoot(value, root) {
  const path = toPosixRel(value).toLowerCase();
  const prefix = String(root || '').toLowerCase();
  return Boolean(path) && (path === prefix || path.startsWith(`${prefix}/`));
}

export function isUnderProjectContent(value) {
  return underRoot(value, PROJECT_CONTENT_ROOT);
}

export function lineProducerContentRoot(folderOrPath) {
  if (isUnderEngineContent(folderOrPath)) return ENGINE_CONTENT_ROOT;
  if (isUnderProjectContent(folderOrPath)) return PROJECT_CONTENT_ROOT;
  return '';
}

export function lineProducerAssetRoot(asset) {
  return lineProducerContentRoot(asset?.folder) || lineProducerContentRoot(asset?.path);
}

export function sameLineProducerRoot(left, right) {
  const a = lineProducerContentRoot(left);
  const b = lineProducerContentRoot(right);
  return Boolean(a) && a === b;
}

export function lineProducerRowRoot(row) {
  return row?.contentRoot || lineProducerAssetRoot(row) || '';
}

/** Project Content starts unlocked. Engine Content, and any unknown root, start locked. */
export function defaultLineProducerRootLocked(rowOrRoot) {
  const root = typeof rowOrRoot === 'string' ? rowOrRoot : lineProducerRowRoot(rowOrRoot);
  return root !== PROJECT_CONTENT_ROOT;
}

export function lineProducerRootLocked(proposal, rowOrRoot) {
  if (proposal?.rootLocked === false) return false;
  if (proposal?.rootLocked === true) return true;
  return defaultLineProducerRootLocked(rowOrRoot);
}

export function physicalFilename(path) {
  const posix = toPosixRel(path);
  const slash = posix.lastIndexOf('/');
  return slash < 0 ? posix : posix.slice(slash + 1);
}

function firstText(...values) {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
}

export function generationProvider(asset) {
  const meta = asset?.meta && typeof asset.meta === 'object' ? asset.meta : {};
  const tagged = (Array.isArray(asset?.tags) ? asset.tags : []).map((tag) => String(tag).toLowerCase());
  const explicit = firstText(meta.provider, meta.generationProvider, meta.aiProvider);
  if (explicit) return explicit;
  if (meta.openArtModelId || meta.openArtStagingId || tagged.includes('openart')) return 'OpenArt';
  if (meta.meshyTaskId || meta.meshyJobId || tagged.includes('meshy')) return 'Meshy';
  if (meta.tripoTaskId || meta.tripoJobId || tagged.includes('tripo')) return 'Tripo';
  if (meta.elevenLabsId || tagged.includes('elevenlabs')) return 'ElevenLabs';
  return '';
}

export function generationPrompt(asset) {
  const meta = asset?.meta && typeof asset.meta === 'object' ? asset.meta : {};
  return firstText(meta.originalGenerationPrompt, meta.generationPrompt, meta.originalPrompt);
}

export function lineProducerNeedsReview(asset) {
  if (!String(asset?.name || '').trim()) return true;
  if (!String(asset?.path || '').trim()) return true;
  if (!String(asset?.folder || '').trim()) return true;
  return false;
}

/**
 * True when this registry entry belongs in the review list.
 * Ownership is taken from folder and path, not from kind.
 * Project Content and Engine Content are both eligible; leftover bare roots are not.
 */
export function isEligibleLineProducerAsset(asset) {
  if (!asset?.id || !KIND_SET.has(String(asset.kind || ''))) return false;
  if (isBuiltinControllerAssetId(asset.id) || asset.meta?.builtin === true) return false;
  const folder = toPosixRel(asset.folder);
  const path = toPosixRel(asset.path);
  if (!path) return false;
  if (isHiddenAssetRelPath(path) || (folder && isHiddenAssetRelPath(folder))) return false;
  if ([path, folder].some((value) => String(value || '').split('/').some((part) => part.startsWith('.')))) {
    return false;
  }
  return Boolean(lineProducerAssetRoot({ folder, path }));
}

function copyAsset(asset) {
  return {
    id: String(asset.id),
    kind: String(asset.kind),
    name: String(asset.name || ''),
    folder: String(asset.folder || ''),
    path: String(asset.path || ''),
    originalName: String(asset.originalName || ''),
    tags: Array.isArray(asset.tags) ? asset.tags.map(String) : [],
    meta: asset.meta && typeof asset.meta === 'object' ? { ...asset.meta } : {},
    createdAt: Number(asset.createdAt) || 0,
    updatedAt: Number(asset.updatedAt) || 0,
  };
}

/**
 * Snapshot eligible Project Content and Engine Content assets.
 * The source registry is not mutated.
 * @returns {{ assets: object[], rows: object[] }}
 */
export function scanLineProducerRegistry(registry) {
  const source = Array.isArray(registry?.assets) ? registry.assets : [];
  const rows = [];
  for (const asset of source) {
    if (!isEligibleLineProducerAsset(asset)) continue;
    const copy = copyAsset(asset);
    const contentRoot = lineProducerAssetRoot(copy);
    rows.push({
      id: copy.id,
      kind: copy.kind,
      kindLabel: LINE_PRODUCER_KIND_LABELS[copy.kind] || copy.kind,
      name: copy.name,
      folder: copy.folder,
      path: copy.path,
      filename: physicalFilename(copy.path),
      originalName: copy.originalName,
      tags: copy.tags,
      provider: generationProvider(copy),
      prompt: generationPrompt(copy),
      needsReview: lineProducerNeedsReview(copy),
      contentRoot,
      asset: copy,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return { assets: rows.map((row) => row.asset), rows };
}

export { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT };
