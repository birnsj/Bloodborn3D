/**
 * Generic library layout — category section headers (Materials-style).
 * Categories are list chrome only; they do not change item document fields.
 * Items following a category id in itemOrder belong to that section until the next category.
 */

import { normalizeIconColor } from '../core/iconColor.js';

/**
 * @param {string} prefix e.g. 'ccat' | 'acat'
 */
export function createItemCategoryId(prefix = 'cat') {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

export function emptyItemLibrary() {
  return { itemOrder: [], categories: {} };
}

/**
 * @param {object|null|undefined} raw
 * @param {string[]} itemIds
 */
export function normalizeItemLibrary(raw, itemIds = []) {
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

  const known = new Set((Array.isArray(itemIds) ? itemIds : []).map(String).filter(Boolean));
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
    if (known.has(id)) {
      seen.add(id);
      itemOrder.push(id);
    }
  }

  const missing = [];
  for (const id of known) {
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
 * @param {object} layout
 * @param {{ id: string, name?: string }[]} items
 * @returns {{ layout: object, nodes: Array }}
 */
export function buildItemLibraryDisplay(layout, items = []) {
  const itemIds = items.map((it) => it.id);
  const state = normalizeItemLibrary(layout, itemIds);
  const byId = new Map(items.map((it) => [it.id, it]));
  const nodes = [];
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
    const item = byId.get(id);
    if (!item) continue;
    if (currentCategory) {
      currentCategory.children.push(item);
    } else {
      nodes.push({ kind: 'item', item });
    }
  }

  return { layout: state, nodes };
}

export function insertItemCategory(layout, { id, name, prefix = 'cat', afterId = null } = {}) {
  const next = {
    itemOrder: [...(layout?.itemOrder || [])],
    categories: { ...(layout?.categories || {}) },
  };
  const catId = id || createItemCategoryId(prefix);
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

export function renameItemCategory(layout, categoryId, name) {
  if (!layout?.categories?.[categoryId]) return layout;
  const prev = layout.categories[categoryId];
  const entry = { name: String(name || '').trim() || prev.name };
  if (prev.iconColor) entry.iconColor = prev.iconColor;
  return {
    itemOrder: [...layout.itemOrder],
    categories: { ...layout.categories, [categoryId]: entry },
  };
}

export function setItemCategoryIconColor(layout, categoryId, iconColor) {
  if (!layout?.categories?.[categoryId]) return layout;
  const prev = layout.categories[categoryId];
  const nextColor = normalizeIconColor(iconColor);
  const entry = { name: prev.name };
  if (nextColor) entry.iconColor = nextColor;
  return {
    itemOrder: [...(layout.itemOrder || [])],
    categories: { ...layout.categories, [categoryId]: entry },
  };
}

export function deleteItemCategory(layout, categoryId) {
  if (!layout?.categories?.[categoryId]) return layout;
  const categories = { ...layout.categories };
  delete categories[categoryId];
  return {
    itemOrder: (layout.itemOrder || []).filter((id) => id !== categoryId),
    categories,
  };
}

/**
 * Place item (or category) ids relative to a target.
 * edge: 'before' | 'after' | 'into' (into = end of category section).
 */
export function placeInItemLibraryOrder(layout, movingIds, { targetId, edge = 'after' } = {}) {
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
