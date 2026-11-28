/**
 * Materials workspace texture library layout — category section headers (list-order chrome).
 * Categories are not folders and do not change asset.folder paths.
 * Following textures in `itemOrder` until the next category belong to that section.
 * Textures not under a manual category are auto-grouped by asset.folder.
 */

import { normalizeIconColor } from '../core/iconColor.js';
import { buildFolderGroupNodes } from './libraryFolderGroups.js';

const CATEGORY_ID_RE = /^tcat_[a-z0-9]+$/i;

export function createTextureCategoryId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `tcat_${rand}`;
}

export function isTextureCategoryId(id, categories = null) {
  const key = String(id || '');
  if (!key) return false;
  if (categories && typeof categories === 'object') {
    return Object.prototype.hasOwnProperty.call(categories, key);
  }
  return CATEGORY_ID_RE.test(key);
}

export function emptyTextureLibrary() {
  return { itemOrder: [], categories: {} };
}

/**
 * @param {object|null|undefined} raw
 * @param {string[]} textureIds — current texture asset ids
 */
export function normalizeTextureLibrary(raw, textureIds = []) {
  const categories = {};
  const rawCats = raw?.categories && typeof raw.categories === 'object' && !Array.isArray(raw.categories)
    ? raw.categories
    : {};
  for (const [id, value] of Object.entries(rawCats)) {
    if (!id || typeof id !== 'string') continue;
    const name = String(value?.name || id).trim() || 'Category';
    const entry = { name };
    const iconColor = normalizeIconColor(value?.iconColor);
    if (iconColor) entry.iconColor = iconColor;
    categories[id] = entry;
  }

  const texIds = new Set((Array.isArray(textureIds) ? textureIds : []).map(String).filter(Boolean));
  const seen = new Set();
  const itemOrder = [];

  for (const rawId of Array.isArray(raw?.itemOrder) ? raw.itemOrder : []) {
    const id = String(rawId || '');
    if (!id || seen.has(id)) continue;
    if (categories[id]) {
      seen.add(id);
      itemOrder.push(id);
      continue;
    }
    if (texIds.has(id)) {
      seen.add(id);
      itemOrder.push(id);
    }
  }

  // New textures land before the first category so folder chrome still shows them.
  const missing = [];
  for (const id of texIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    missing.push(id);
  }
  if (missing.length) {
    let insertAt = itemOrder.findIndex((id) => categories[id]);
    if (insertAt < 0) insertAt = itemOrder.length;
    itemOrder.splice(insertAt, 0, ...missing);
  }

  for (const id of Object.keys(categories)) {
    if (!seen.has(id)) {
      itemOrder.push(id);
      seen.add(id);
    }
  }

  return { itemOrder, categories };
}

/**
 * Display nodes for the Materials workspace texture library list.
 * Manual categories after folder groups; remaining textures grouped by folder.
 * @returns {{ layout: object, nodes: Array }}
 */
export function buildTextureLibraryDisplay(layout, textures = []) {
  const textureIds = textures.map((t) => t.id);
  const state = normalizeTextureLibrary(layout, textureIds);
  const byId = new Map(textures.map((t) => [t.id, t]));
  const orderIndex = new Map(state.itemOrder.map((id, i) => [id, i]));
  const nodes = [];
  const claimed = new Set();
  let currentCategory = null;

  for (const id of state.itemOrder) {
    if (state.categories[id]) {
      currentCategory = {
        kind: 'category',
        id,
        name: state.categories[id].name,
        iconColor: state.categories[id].iconColor || null,
        children: [],
      };
      nodes.push(currentCategory);
      continue;
    }
    const asset = byId.get(id);
    if (!asset) continue;
    if (currentCategory) {
      currentCategory.children.push(asset);
      claimed.add(asset.id);
    }
  }

  const folderNodes = buildFolderGroupNodes(textures, claimed, orderIndex, {
    defaultFolder: 'Textures',
    idPrefix: 'tfolder:',
  });

  return { layout: state, nodes: [...folderNodes, ...nodes] };
}

export function insertTextureCategory(layout, { id, name, afterId = null } = {}) {
  const next = {
    itemOrder: [...(layout?.itemOrder || [])],
    categories: { ...(layout?.categories || {}) },
  };
  const catId = id || createTextureCategoryId();
  next.categories[catId] = { name: String(name || 'New Category').trim() || 'New Category' };
  next.itemOrder = next.itemOrder.filter((x) => x !== catId);
  if (afterId && next.itemOrder.includes(afterId)) {
    const idx = next.itemOrder.indexOf(afterId);
    next.itemOrder.splice(idx + 1, 0, catId);
  } else {
    next.itemOrder.push(catId);
  }
  return { layout: next, id: catId };
}

export function renameTextureCategory(layout, categoryId, name) {
  if (!layout?.categories?.[categoryId]) return layout;
  const prev = layout.categories[categoryId];
  const entry = {
    name: String(name || '').trim() || prev.name,
  };
  if (prev.iconColor) entry.iconColor = prev.iconColor;
  return {
    itemOrder: [...layout.itemOrder],
    categories: {
      ...layout.categories,
      [categoryId]: entry,
    },
  };
}

export function setTextureCategoryIconColor(layout, categoryId, iconColor) {
  if (!layout?.categories?.[categoryId]) return layout;
  const prev = layout.categories[categoryId];
  const nextColor = normalizeIconColor(iconColor);
  const entry = { name: prev.name };
  if (nextColor) entry.iconColor = nextColor;
  return {
    itemOrder: [...(layout.itemOrder || [])],
    categories: {
      ...layout.categories,
      [categoryId]: entry,
    },
  };
}

/** Remove category header only — textures stay in itemOrder. */
export function deleteTextureCategory(layout, categoryId) {
  if (!layout?.categories?.[categoryId]) return layout;
  const categories = { ...layout.categories };
  delete categories[categoryId];
  return {
    itemOrder: (layout.itemOrder || []).filter((id) => id !== categoryId),
    categories,
  };
}

/**
 * Place texture (or category) ids relative to a target.
 * edge: 'before' | 'after' | 'into' (into = end of category section).
 */
export function placeInTextureLibraryOrder(layout, movingIds, { targetId, edge = 'after' } = {}) {
  const moving = (movingIds || []).map(String).filter(Boolean);
  if (!moving.length || !targetId) return layout;
  const movingSet = new Set(moving);
  const without = (layout?.itemOrder || []).filter((id) => !movingSet.has(id));
  const targetIdx = without.indexOf(targetId);
  if (targetIdx < 0) return layout;

  let insertAt;
  if (edge === 'into' && layout.categories?.[targetId]) {
    let end = targetIdx + 1;
    while (end < without.length && !layout.categories?.[without[end]]) end += 1;
    insertAt = end;
  } else if (edge === 'before') {
    insertAt = targetIdx;
  } else {
    insertAt = targetIdx + 1;
  }

  return {
    itemOrder: [...without.slice(0, insertAt), ...moving, ...without.slice(insertAt)],
    categories: { ...(layout?.categories || {}) },
  };
}
