/**
 * Canvas (work board / mindmap) document. Engine-neutral plain data: no React, no Three.js, no Node.
 * Items sit in world space; image cards reference Project Art by id/path (pixels are not stored here).
 */
import { createId } from './ids.js';

export const CANVAS_SCHEMA_VERSION = 1;
export const CANVAS_ITEM_TYPES = Object.freeze(['image', 'sticky', 'label', 'frame', 'prompt']);
export const STICKY_COLORS = Object.freeze(['yellow', 'pink', 'blue', 'green']);
export const CANVAS_ZOOM_MIN = 0.15;
export const CANVAS_ZOOM_MAX = 4;

/** Named board backgrounds (saved with the canvas). */
export const CANVAS_BACKGROUNDS = Object.freeze([
  { id: 'default', label: 'Default', color: '' },
  { id: 'slate', label: 'Slate', color: '#1a1f28' },
  { id: 'charcoal', label: 'Charcoal', color: '#121212' },
  { id: 'navy', label: 'Navy', color: '#121a2a' },
  { id: 'forest', label: 'Forest', color: '#121a14' },
  { id: 'plum', label: 'Plum', color: '#1a1420' },
  { id: 'paper', label: 'Paper', color: '#e8e4dc' },
  { id: 'whiteboard', label: 'Whiteboard', color: '#f4f4f2' },
]);

export const CANVAS_BACKGROUND_IDS = Object.freeze(CANVAS_BACKGROUNDS.map((b) => b.id));

/** Board UI tools that persist with the canvas asset. */
export const CANVAS_TOOL_IDS = Object.freeze([
  'select', 'sticky', 'label', 'frame', 'connect', 'pan',
]);

/** Default AI provider id stored on prompt nodes. */
export const CANVAS_PROMPT_DEFAULT_PROVIDER = 'openart';
/** Default purpose id stored on prompt nodes (OpenArt Object List). */
export const CANVAS_PROMPT_DEFAULT_PURPOSE = 'object_list';
/** Default generation mode on prompt nodes (OpenArt text2image). */
export const CANVAS_PROMPT_DEFAULT_MODE = 'text2image';
/** Default 3D batch scope on prompt nodes (whole linked sheet vs each checked). */
export const CANVAS_PROMPT_DEFAULT_MESH_SCOPE = 'whole_sheet';

export function canvasBackgroundColor(id) {
  const entry = CANVAS_BACKGROUNDS.find((b) => b.id === id);
  return entry?.color || '';
}

export function normalizeBackground(raw) {
  const id = String(raw || '').trim();
  return CANVAS_BACKGROUND_IDS.includes(id) ? id : 'default';
}

export function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const tool = String(src.tool || '').trim();
  return {
    tool: CANVAS_TOOL_IDS.includes(tool) ? tool : 'select',
  };
}

export function setCanvasSettings(doc, patch = {}) {
  const next = cloneCanvas(doc);
  next.settings = normalizeSettings({ ...(doc.settings || {}), ...patch });
  return next;
}

export class CanvasError extends Error {
  constructor(message, code = 'INVALID_CANVAS') {
    super(message);
    this.name = 'CanvasError';
    this.code = code;
  }
}

export const cloneCanvas = (doc) => JSON.parse(JSON.stringify(doc));

function clampNum(value, lo, hi, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(hi, Math.max(lo, n));
}

function clampSize(value, fallback, min = 40, max = 4000) {
  return clampNum(value, min, max, fallback);
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function createCanvas(partial = {}) {
  return {
    schemaVersion: CANVAS_SCHEMA_VERSION,
    id: typeof partial.id === 'string' && partial.id ? partial.id : null,
    name: typeof partial.name === 'string' && partial.name.trim()
      ? partial.name.trim()
      : 'Untitled Canvas',
    view: normalizeView(partial.view),
    background: normalizeBackground(partial.background),
    settings: normalizeSettings(partial.settings),
    items: Array.isArray(partial.items) ? partial.items.map(normalizeItem).filter(Boolean) : [],
    connectors: Array.isArray(partial.connectors)
      ? partial.connectors.map(normalizeConnector).filter(Boolean)
      : [],
    collapsedIds: Array.isArray(partial.collapsedIds)
      ? [...new Set(partial.collapsedIds.map(String).filter(Boolean))]
      : [],
  };
}

export function normalizeView(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    x: finiteOr(src.x, 0),
    y: finiteOr(src.y, 0),
    zoom: clampNum(src.zoom, CANVAS_ZOOM_MIN, CANVAS_ZOOM_MAX, 1),
  };
}

export const IMAGE_CARD_MAX_EDGE = 280;
export const IMAGE_CARD_MIN_EDGE = 80;

/**
 * Fit a card to an image's natural aspect ratio, capped so long/tall images stay usable.
 * @returns {{ w: number, h: number }}
 */
export function fitImageCardSize(naturalW, naturalH, maxEdge = IMAGE_CARD_MAX_EDGE) {
  const nw = Number(naturalW);
  const nh = Number(naturalH);
  if (!(nw > 0) || !(nh > 0)) {
    return { w: 220, h: 160 };
  }
  const max = Math.max(IMAGE_CARD_MIN_EDGE, Number(maxEdge) || IMAGE_CARD_MAX_EDGE);
  // Downscale only — keep small images at natural size (floored by min edge).
  const scale = Math.min(1, max / nw, max / nh);
  return {
    w: Math.max(IMAGE_CARD_MIN_EDGE, Math.round(nw * scale)),
    h: Math.max(IMAGE_CARD_MIN_EDGE, Math.round(nh * scale)),
  };
}

export function createImageItem(partial = {}) {
  return normalizeItem({
    type: 'image',
    id: partial.id,
    x: partial.x ?? 80,
    y: partial.y ?? 80,
    w: partial.w ?? 220,
    h: partial.h ?? 160,
    zIndex: partial.zIndex,
    artItemId: partial.artItemId || '',
    artPath: partial.artPath || '',
    textureAssetId: partial.textureAssetId || '',
    sourceUrl: partial.sourceUrl || '',
    title: partial.title || '',
    /** Mesh-result thumbs — connected for layout, never used as AI references. */
    meshThumb: partial.meshThumb,
  });
}

export function createStickyItem(partial = {}) {
  return normalizeItem({
    type: 'sticky',
    id: partial.id,
    x: partial.x ?? 120,
    y: partial.y ?? 120,
    w: partial.w ?? 180,
    h: partial.h ?? 140,
    zIndex: partial.zIndex,
    text: partial.text ?? '',
    color: partial.color,
  });
}

/** AI prompt card: For / provider / mode / text live on the node (not the toolbar). */
export function createPromptItem(partial = {}) {
  return normalizeItem({
    type: 'prompt',
    id: partial.id,
    x: partial.x ?? 120,
    y: partial.y ?? 120,
    w: partial.w ?? 320,
    h: partial.h ?? 300,
    zIndex: partial.zIndex,
    text: partial.text ?? '',
    purposeId: partial.purposeId,
    providerId: partial.providerId,
    modeId: partial.modeId,
    selectedListItems: partial.selectedListItems,
    meshScopeId: partial.meshScopeId,
  });
}

export function createLabelItem(partial = {}) {
  return normalizeItem({
    type: 'label',
    id: partial.id,
    x: partial.x ?? 100,
    y: partial.y ?? 100,
    w: partial.w ?? 200,
    h: partial.h ?? 40,
    zIndex: partial.zIndex,
    text: partial.text ?? 'Label',
  });
}

export function createFrameItem(partial = {}) {
  return normalizeItem({
    type: 'frame',
    id: partial.id,
    x: partial.x ?? 40,
    y: partial.y ?? 40,
    w: partial.w ?? 480,
    h: partial.h ?? 320,
    zIndex: partial.zIndex ?? 0,
    title: partial.title ?? 'Frame',
    childIds: partial.childIds,
  });
}

export function createConnector(partial = {}) {
  return normalizeConnector({
    id: partial.id,
    from: partial.from,
    to: partial.to,
    label: partial.label,
  });
}

export function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = String(raw.type || '');
  if (!CANVAS_ITEM_TYPES.includes(type)) return null;
  const id = String(raw.id || '').trim() || createId('citem');
  const base = {
    id,
    type,
    x: finiteOr(raw.x, 0),
    y: finiteOr(raw.y, 0),
    w: clampSize(
      raw.w,
      type === 'label' ? 200 : type === 'frame' ? 480 : type === 'prompt' ? 320 : 180,
    ),
    h: clampSize(
      raw.h,
      type === 'label' ? 40 : type === 'frame' ? 320 : type === 'prompt' ? 280 : 140,
      24,
      4000,
    ),
    zIndex: Math.round(finiteOr(raw.zIndex, type === 'frame' ? 0 : 1)),
  };
  if (type === 'image') {
    return {
      ...base,
      artItemId: String(raw.artItemId || '').trim(),
      artPath: String(raw.artPath || '').trim(),
      textureAssetId: String(raw.textureAssetId || '').trim(),
      sourceUrl: String(raw.sourceUrl || '').trim(),
      title: String(raw.title || '').trim(),
      meshThumb: raw.meshThumb === true,
    };
  }
  if (type === 'sticky') {
    const color = STICKY_COLORS.includes(raw.color) ? raw.color : 'yellow';
    return {
      ...base,
      text: typeof raw.text === 'string' ? raw.text : '',
      color,
    };
  }
  if (type === 'prompt') {
    const providerId = String(raw.providerId || '').trim() || CANVAS_PROMPT_DEFAULT_PROVIDER;
    const purposeId = String(raw.purposeId || '').trim() || CANVAS_PROMPT_DEFAULT_PURPOSE;
    const modeId = String(raw.modeId || '').trim() || CANVAS_PROMPT_DEFAULT_MODE;
    /** Explicit checklist selection for Object List; omit / null = all selected. */
    const selectedListItems = Array.isArray(raw.selectedListItems)
      ? raw.selectedListItems.map((s) => String(s || '').trim()).filter(Boolean)
      : null;
    const meshScopeRaw = String(raw.meshScopeId || '').trim();
    const meshScopeId = meshScopeRaw === 'each_selected' || meshScopeRaw === 'whole_sheet'
      ? meshScopeRaw
      : CANVAS_PROMPT_DEFAULT_MESH_SCOPE;
    return {
      ...base,
      text: typeof raw.text === 'string' ? raw.text : '',
      providerId,
      purposeId,
      modeId,
      selectedListItems,
      meshScopeId,
    };
  }
  if (type === 'label') {
    return {
      ...base,
      text: typeof raw.text === 'string' ? raw.text : 'Label',
    };
  }
  const childIds = Array.isArray(raw.childIds)
    ? [...new Set(raw.childIds.map(String).filter(Boolean))]
    : [];
  return {
    ...base,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Frame',
    childIds,
  };
}

export function normalizeConnector(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const from = String(raw.from || '').trim();
  const to = String(raw.to || '').trim();
  if (!from || !to || from === to) return null;
  return {
    id: String(raw.id || '').trim() || createId('cedge'),
    from,
    to,
    label: typeof raw.label === 'string' ? raw.label.trim() : '',
  };
}

/** Strict load path: rejects unknown schema / broken graphs. */
export function normalizeCanvas(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new CanvasError('Canvas must be an object', 'INVALID_CANVAS');
  }
  const version = Number(raw.schemaVersion);
  if (version !== CANVAS_SCHEMA_VERSION) {
    throw new CanvasError(
      `Unsupported canvas schemaVersion ${raw.schemaVersion}`,
      'INVALID_CANVAS',
    );
  }
  const doc = createCanvas(raw);
  const itemIds = new Set(doc.items.map((it) => it.id));
  if (itemIds.size !== doc.items.length) {
    throw new CanvasError('Duplicate canvas item ids', 'INVALID_CANVAS');
  }
  doc.connectors = doc.connectors.filter((c) => itemIds.has(c.from) && itemIds.has(c.to));
  const edgeKeys = new Set();
  doc.connectors = doc.connectors.filter((c) => {
    const key = `${c.from}->${c.to}`;
    if (edgeKeys.has(key)) return false;
    edgeKeys.add(key);
    return true;
  });
  for (const item of doc.items) {
    if (item.type !== 'frame') continue;
    item.childIds = item.childIds.filter((cid) => itemIds.has(cid) && cid !== item.id);
  }
  doc.collapsedIds = doc.collapsedIds.filter((id) => itemIds.has(id));
  return doc;
}

export function findItem(doc, itemId) {
  return doc.items.find((it) => it.id === itemId) || null;
}

export function canvasItemCount(doc) {
  return {
    items: doc.items.length,
    connectors: doc.connectors.length,
  };
}

/** Child ids reachable via connectors from `rootId` (outgoing edges). */
export function childrenOf(doc, rootId) {
  const id = String(rootId || '');
  return doc.connectors.filter((c) => c.from === id).map((c) => c.to);
}

/** All descendants via connectors (BFS). */
export function descendantIds(doc, rootId) {
  const out = [];
  const seen = new Set([String(rootId || '')]);
  const queue = [...childrenOf(doc, rootId)];
  while (queue.length) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    for (const child of childrenOf(doc, id)) queue.push(child);
  }
  return out;
}

/**
 * Items hidden because an ancestor is collapsed.
 * Collapsed nodes themselves stay visible; their descendants hide.
 */
export function hiddenItemIds(doc) {
  const hidden = new Set();
  for (const rootId of doc.collapsedIds || []) {
    for (const id of descendantIds(doc, rootId)) hidden.add(id);
  }
  return hidden;
}

export function isItemCollapsed(doc, itemId) {
  return (doc.collapsedIds || []).includes(String(itemId || ''));
}

export function setItemCollapsed(doc, itemId, collapsed) {
  const id = String(itemId || '');
  if (!id || !findItem(doc, id)) return doc;
  const next = cloneCanvas(doc);
  const set = new Set(next.collapsedIds);
  if (collapsed) set.add(id);
  else set.delete(id);
  next.collapsedIds = [...set];
  return next;
}

export function upsertItem(doc, item) {
  const normalized = normalizeItem(item);
  if (!normalized) throw new CanvasError('Invalid canvas item');
  const next = cloneCanvas(doc);
  const idx = next.items.findIndex((it) => it.id === normalized.id);
  if (idx >= 0) next.items[idx] = normalized;
  else next.items.push(normalized);
  return next;
}

export function removeItems(doc, itemIds) {
  const drop = new Set((itemIds || []).map(String).filter(Boolean));
  if (!drop.size) return doc;
  const next = cloneCanvas(doc);
  next.items = next.items.filter((it) => !drop.has(it.id));
  for (const item of next.items) {
    if (item.type === 'frame') {
      item.childIds = item.childIds.filter((cid) => !drop.has(cid));
    }
  }
  next.connectors = next.connectors.filter((c) => !drop.has(c.from) && !drop.has(c.to));
  next.collapsedIds = next.collapsedIds.filter((id) => !drop.has(id));
  return next;
}

export function addConnector(doc, partial) {
  const edge = normalizeConnector(partial);
  if (!edge) throw new CanvasError('Invalid connector');
  if (!findItem(doc, edge.from) || !findItem(doc, edge.to)) {
    throw new CanvasError('Connector endpoints must exist');
  }
  const next = cloneCanvas(doc);
  if (next.connectors.some((c) => c.from === edge.from && c.to === edge.to)) return next;
  next.connectors.push(edge);
  return next;
}

export function removeConnector(doc, connectorId) {
  const id = String(connectorId || '');
  const next = cloneCanvas(doc);
  next.connectors = next.connectors.filter((c) => c.id !== id);
  return next;
}

export function setCanvasName(doc, name) {
  const next = cloneCanvas(doc);
  const trimmed = String(name || '').trim();
  next.name = trimmed || 'Untitled Canvas';
  return next;
}

export function setCanvasBackground(doc, background) {
  const next = cloneCanvas(doc);
  next.background = normalizeBackground(background);
  return next;
}

export function setCanvasView(doc, view) {
  const next = cloneCanvas(doc);
  next.view = normalizeView({ ...next.view, ...view });
  return next;
}

export function bringToFront(doc, itemId) {
  const next = cloneCanvas(doc);
  let maxZ = 0;
  for (const it of next.items) maxZ = Math.max(maxZ, it.zIndex || 0);
  const item = next.items.find((it) => it.id === itemId);
  if (!item) return doc;
  item.zIndex = maxZ + 1;
  return next;
}
