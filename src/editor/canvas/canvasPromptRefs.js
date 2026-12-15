/**
 * Resolve whiteboard image cards linked to an AI prompt node (via connectors either way).
 */
import { uploadOpenArtReference } from '../../io/openArtClient.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import {
  getProjectArtState,
  projectArtFullImageUrl,
  projectArtPreviewUrl,
  projectArtStageReferences,
} from '../projectArt/projectArtStore.js';

/**
 * Best display / fetch URL for a whiteboard image card.
 * @param {object} imageItem
 * @param {object|null} registry
 * @returns {{ url: string, name: string } | null}
 */
export function resolveCanvasImageUrl(imageItem, registry = null) {
  if (!imageItem || imageItem.type !== 'image') return null;
  const artState = getProjectArtState();
  const art = imageItem.artItemId
    ? (artState.library?.items?.find((x) => x.id === imageItem.artItemId)
      || artState.externalItemsById?.[imageItem.artItemId])
    : null;
  let url = art ? (projectArtFullImageUrl(art) || projectArtPreviewUrl(art)) : null;
  let name = art?.title || imageItem.title || 'board-reference';
  if (!url && imageItem.textureAssetId && registry) {
    const asset = findAsset(registry, imageItem.textureAssetId);
    url = asset?.path ? publicAssetUrl(asset.path) : null;
    name = asset?.name || name;
  }
  if (!url && imageItem.sourceUrl) {
    url = imageItem.sourceUrl;
  }
  if (!url) return null;
  return { url: String(url), name: String(name || 'board-reference') };
}

/**
 * @param {object} doc canvas document
 * @param {string} itemId AI / prompt node id
 * @returns {object[]} image items connected to the node
 */
export function linkedImageItemsFor(doc, itemId) {
  const id = String(itemId || '');
  if (!id || !doc) return [];
  const linked = new Set();
  for (const c of doc.connectors || []) {
    if (c.from === id) linked.add(c.to);
    if (c.to === id) linked.add(c.from);
  }
  return (doc.items || []).filter((it) => (
    it.type === 'image'
    && linked.has(it.id)
    // Mesh-result thumbs stay connected for layout but are not generation references.
    && it.meshThumb !== true
  ));
}

async function fileFromUrl(url, name = 'reference.png') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load image (${res.status})`);
  const blob = await res.blob();
  const type = blob.type || 'image/png';
  const base = String(name || 'reference').replace(/\.[^.]+$/, '') || 'reference';
  const ext = type.includes('jpeg') || type.includes('jpg') ? 'jpg' : 'png';
  return new File([blob], `${base}.${ext}`, { type });
}

/**
 * Stage the first linked board image for OpenArt --image (Project Art preferred).
 * @param {object[]} imageItems
 * @param {object|null} registry Asset registry (for texture cards)
 * @returns {Promise<{
 *   referenceFileName: string|null,
 *   referenceStagingPath: string|null,
 *   referenceStagingId: string|null,
 *   artItemIds: string[],
 *   count: number,
 * }>}
 */
export async function stageLinkedCanvasImages(imageItems, registry = null) {
  const images = Array.isArray(imageItems) ? imageItems.filter((i) => i?.type === 'image') : [];
  const artItemIds = images.map((i) => i.artItemId).filter(Boolean);
  const empty = {
    referenceFileName: null,
    referenceStagingPath: null,
    referenceStagingId: null,
    artItemIds,
    count: images.length,
  };
  if (!images.length) return empty;

  // Prefer Project Art staging when any card has an artItemId.
  if (artItemIds.length) {
    const staged = await projectArtStageReferences({
      itemIds: artItemIds,
      maxRefs: Math.max(1, artItemIds.length),
    });
    const first = staged.staged?.[0];
    if (first) {
      return {
        ...empty,
        referenceFileName: first.originalName || first.fileName || 'art-reference',
        referenceStagingPath: first.absolutePath,
        referenceStagingId: first.stagingId || null,
      };
    }
  }

  const first = images[0];
  const resolved = resolveCanvasImageUrl(first, registry);
  if (!resolved) return empty;
  const { url, name } = resolved;

  const file = await fileFromUrl(url, name);
  const uploaded = await uploadOpenArtReference(file);
  return {
    ...empty,
    referenceFileName: uploaded.originalName || file.name,
    referenceStagingPath: uploaded.absolutePath,
    referenceStagingId: uploaded.stagingId || null,
  };
}
