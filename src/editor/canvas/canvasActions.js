import {
  addConnector,
  bringToFront,
  createConnector,
  createFrameItem,
  createImageItem,
  createLabelItem,
  createPromptItem,
  createStickyItem,
  fitImageCardSize,
  normalizeSettings,
  normalizeView,
  removeItems,
  setCanvasBackground,
  setCanvasName,
  setCanvasSettings,
  setItemCollapsed,
  upsertItem,
} from '../../core/canvasDoc.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import {
  editImage,
  imageSourceFromAsset,
  imageSourceFromProjectArt,
} from '../imageEdit/imageEditLaunch.js';
import {
  getProjectArtState,
  projectArtFullImageUrl,
  projectArtPreviewUrl,
} from '../projectArt/projectArtStore.js';
import { canvasDoc, getCanvasEditorState, setCanvasEditorUi, setCanvasMessage } from './canvasStore.js';

function loadImageSize(url) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function renameCanvas(name) {
  canvasDoc.apply('Rename canvas', (doc) => setCanvasName(doc, name));
}

export function changeCanvasBackground(background) {
  canvasDoc.apply('Change background', (doc) => setCanvasBackground(doc, background));
}

/** Pan/zoom lives in UI until save (keeps undo focused on board items). */
export function setViewNow(view) {
  const { ui } = getCanvasEditorState();
  setCanvasEditorUi({ view: normalizeView({ ...ui.view, ...view }) });
}

export function selectItems(ids) {
  setCanvasEditorUi({
    selection: (ids || []).map(String).filter(Boolean),
    connectFromId: null,
  });
}

export function setTool(tool) {
  const next = normalizeSettings({ tool }).tool;
  setCanvasEditorUi({ tool: next, connectFromId: null });
  const { canvas } = getCanvasEditorState();
  if (normalizeSettings(canvas.settings).tool === next) return;
  // Persist with the board (autosave) but do not push an undo step for tool clicks.
  canvasDoc.replaceWithoutHistory(setCanvasSettings(canvas, { tool: next }), { dirty: true });
}

/** World-space point at the centre of the current board view (for Send to Whiteboard drops). */
export function viewCenterWorld() {
  const { ui } = getCanvasEditorState();
  const view = normalizeView(ui.view);
  const zoom = view.zoom || 1;
  // Approximate the visible board; callers stagger multiple cards from this point.
  return {
    x: (-view.x + 480) / zoom,
    y: (-view.y + 280) / zoom,
  };
}

export function placeStickyAt(worldX, worldY) {
  const item = createStickyItem({ x: worldX - 90, y: worldY - 70 });
  canvasDoc.apply('Add sticky', (doc) => upsertItem(doc, item));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/** Place an empty AI prompt card (For / provider / Generate live on the node). */
export function placePromptAt(worldX, worldY) {
  const item = createPromptItem({ x: worldX - 160, y: worldY - 140 });
  canvasDoc.apply('Add AI node', (doc) => upsertItem(doc, item));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/** Toolbar AI button — drop a prompt card at the view centre. */
export function placeAiNodeAtViewCenter() {
  const center = viewCenterWorld();
  return placePromptAt(center.x, center.y);
}

/** Start Connect from this AI node so the next click on an image hooks it. */
export function beginLinkFromAiNode(itemId) {
  const id = String(itemId || '');
  if (!id) return;
  setCanvasEditorUi({
    tool: 'connect',
    connectFromId: id,
    selection: [id],
  });
  setCanvasMessage('Click an image card to link it to this AI node.');
}

export function placeLabelAt(worldX, worldY) {
  const item = createLabelItem({ x: worldX - 100, y: worldY - 20 });
  canvasDoc.apply('Add label', (doc) => upsertItem(doc, item));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

export function placeFrameAt(worldX, worldY) {
  const item = createFrameItem({ x: worldX - 240, y: worldY - 160 });
  canvasDoc.apply('Add frame', (doc) => upsertItem(doc, item));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/**
 * Place a Project Art image to the right of an existing card and optionally connect it.
 * @param {{
 *   besideItemId: string,
 *   artItemId: string,
 *   artPath?: string,
 *   title?: string,
 *   connectFromId?: string | null,
 * }} opts
 */
export async function placeArtImageBesideItem({
  besideItemId,
  artItemId,
  artPath = '',
  title = '',
  connectFromId = null,
}) {
  const beside = canvasDoc.canvas.items.find((it) => it.id === besideItemId);
  const worldX = beside ? beside.x + beside.w + 48 : 200;
  const worldY = beside ? beside.y + beside.h / 2 : 200;
  const imageId = await addArtImageCard({
    artItemId,
    artPath,
    title,
    worldX: worldX + 110,
    worldY,
  });
  if (connectFromId && imageId) {
    canvasDoc.tryApply('Connect sheet', (doc) => addConnector(doc, createConnector({
      from: connectFromId,
      to: imageId,
    })));
  }
  return imageId;
}

/** Place a Project Art image; card size follows the image aspect ratio. */
export async function addArtImageCard({ artItemId, artPath, title, worldX, worldY, width, height }) {
  let size = (width > 0 && height > 0) ? fitImageCardSize(width, height) : null;
  if (!size) {
    const artState = getProjectArtState();
    const art = artState.library?.items?.find((x) => x.id === artItemId)
      || artState.externalItemsById?.[artItemId]
      || null;
    const url = art ? (projectArtFullImageUrl(art) || projectArtPreviewUrl(art)) : null;
    const natural = await loadImageSize(url);
    size = natural ? fitImageCardSize(natural.w, natural.h) : fitImageCardSize(220, 160);
  }
  const item = createImageItem({
    artItemId,
    artPath,
    title: title || '',
    x: worldX - size.w / 2,
    y: worldY - size.h / 2,
    w: size.w,
    h: size.h,
  });
  canvasDoc.apply('Add image', (doc) => bringToFront(upsertItem(doc, item), item.id));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/** Place a Content Browser texture on the board. */
export async function addTextureImageCard({
  textureAssetId, title, worldX, worldY, width, height, registry = null,
}) {
  const asset = registry ? findAsset(registry, textureAssetId) : null;
  const url = asset?.path ? publicAssetUrl(asset.path) : null;
  let size = (width > 0 && height > 0) ? fitImageCardSize(width, height) : null;
  if (!size) {
    const natural = await loadImageSize(url);
    size = natural ? fitImageCardSize(natural.w, natural.h) : fitImageCardSize(220, 160);
  }
  const item = createImageItem({
    textureAssetId,
    title: title || asset?.name || '',
    x: worldX - size.w / 2,
    y: worldY - size.h / 2,
    w: size.w,
    h: size.h,
  });
  canvasDoc.apply('Add image', (doc) => bringToFront(upsertItem(doc, item), item.id));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/**
 * Place a mesh result thumbnail under/ beside an AI node and connect them.
 * Prefer Project Art id (no data-URL bloat). Marked meshThumb so AI refs ignore it.
 * @param {{
 *   aiItemId: string,
 *   sourceUrl?: string,
 *   artItemId?: string,
 *   artPath?: string,
 *   title?: string,
 *   index?: number,
 * }} opts
 */
export async function placeConnectedMeshThumbnail({
  aiItemId,
  sourceUrl = '',
  artItemId = '',
  artPath = '',
  title = '',
  index = 0,
}) {
  const beside = canvasDoc.canvas.items.find((it) => it.id === aiItemId);
  const i = Math.max(0, Number(index) || 0);
  const col = i % 4;
  const row = Math.floor(i / 4);
  const baseX = beside ? beside.x : 120;
  const baseY = beside ? beside.y + beside.h + 28 : 400;
  const worldX = baseX + col * 150 + 70;
  const worldY = baseY + row * 150 + 70;
  const size = fitImageCardSize(256, 256);
  const item = createImageItem({
    artItemId: artItemId || '',
    artPath: artPath || '',
    sourceUrl: artItemId ? '' : (sourceUrl || ''),
    title: title || 'Mesh',
    x: worldX - size.w / 2,
    y: worldY - size.h / 2,
    w: size.w,
    h: size.h,
    meshThumb: true,
  });
  canvasDoc.apply('Add mesh thumb', (doc) => bringToFront(upsertItem(doc, item), item.id));
  if (aiItemId && item.id) {
    canvasDoc.tryApply('Connect mesh thumb', (doc) => addConnector(doc, createConnector({
      from: aiItemId,
      to: item.id,
    })));
  }
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/** Place an image from a URL (e.g. OpenArt staging preview — keep via Save to Project Art). */
export async function addUrlImageCard({
  sourceUrl, title, worldX, worldY, width, height,
}) {
  let size = (width > 0 && height > 0) ? fitImageCardSize(width, height) : null;
  if (!size) {
    const natural = await loadImageSize(sourceUrl);
    size = natural ? fitImageCardSize(natural.w, natural.h) : fitImageCardSize(220, 160);
  }
  const item = createImageItem({
    sourceUrl,
    title: title || '',
    x: worldX - size.w / 2,
    y: worldY - size.h / 2,
    w: size.w,
    h: size.h,
  });
  canvasDoc.apply('Add image', (doc) => bringToFront(upsertItem(doc, item), item.id));
  setCanvasEditorUi({ selection: [item.id], tool: 'select' });
  return item.id;
}

/** Once natural size is known, snap an existing image card to that aspect (no-op if already close). */
export function applyImageCardAspect(itemId, naturalW, naturalH) {
  const item = canvasDoc.canvas.items.find((it) => it.id === itemId);
  if (!item || item.type !== 'image') return;
  const next = fitImageCardSize(naturalW, naturalH);
  const sameAspect = Math.abs((item.w / item.h) - (next.w / next.h)) < 0.02;
  const similarSize = Math.abs(item.w - next.w) < 4 && Math.abs(item.h - next.h) < 4;
  if (sameAspect && similarSize) return;
  // Keep center fixed while resizing to aspect.
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  canvasDoc.apply('Fit image aspect', (doc) => upsertItem(doc, {
    ...item,
    w: next.w,
    h: next.h,
    x: cx - next.w / 2,
    y: cy - next.h / 2,
  }));
}

export function updateItemFields(itemId, patch) {
  canvasDoc.apply('Edit item', (doc) => {
    const item = doc.items.find((it) => it.id === itemId);
    if (!item) return doc;
    return upsertItem(doc, { ...item, ...patch, id: itemId, type: item.type });
  });
}

export function beginMove() {
  canvasDoc.beginLive();
}

export function moveItemsLive(itemIds, dx, dy) {
  const ids = new Set((itemIds || []).map(String));
  canvasDoc.live((base) => ({
    ...base,
    items: base.items.map((it) => (
      ids.has(it.id) ? { ...it, x: it.x + dx, y: it.y + dy } : it
    )),
  }));
}

export function endMoveItems() {
  canvasDoc.endLive('Move items');
}

export function deleteSelected() {
  const { selection } = getCanvasEditorState();
  const ids = (selection || []).map(String).filter(Boolean);
  if (!ids.length) return;
  canvasDoc.apply('Delete items', (doc) => removeItems(doc, ids));
  setCanvasEditorUi({ selection: [] });
}

export function deleteItemById(itemId) {
  const id = String(itemId || '');
  if (!id) return;
  canvasDoc.apply('Delete item', (doc) => removeItems(doc, [id]));
  const { selection } = getCanvasEditorState();
  if ((selection || []).includes(id)) {
    setCanvasEditorUi({ selection: (selection || []).filter((x) => x !== id) });
  }
}

export function handleConnectClick(itemId) {
  const id = String(itemId || '');
  if (!id) return;
  const { ui } = getCanvasEditorState();
  const from = ui.connectFromId;
  if (!from) {
    setCanvasEditorUi({ connectFromId: id, selection: [id] });
    return;
  }
  if (from === id) {
    setCanvasEditorUi({ connectFromId: null });
    return;
  }
  const err = canvasDoc.tryApply('Connect', (doc) => addConnector(doc, createConnector({
    from,
    to: id,
  })));
  if (err) setCanvasMessage(err);
  setCanvasEditorUi({ connectFromId: null, selection: [id], tool: 'select' });
}

export function addChildSticky(parentId) {
  const parent = canvasDoc.canvas.items.find((it) => it.id === parentId);
  if (!parent) return null;
  const child = createStickyItem({
    x: parent.x + parent.w + 40,
    y: parent.y + 20,
  });
  canvasDoc.apply('Add child sticky', (doc) => {
    let next = upsertItem(doc, child);
    next = addConnector(next, createConnector({ from: parentId, to: child.id }));
    return next;
  });
  setCanvasEditorUi({ selection: [child.id], tool: 'select' });
  return child.id;
}

export function toggleCollapse(itemId) {
  const id = String(itemId || '');
  const collapsed = (canvasDoc.canvas.collapsedIds || []).includes(id);
  canvasDoc.apply(collapsed ? 'Expand branch' : 'Collapse branch', (doc) => (
    setItemCollapsed(doc, id, !collapsed)
  ));
}

export function undoCanvas() {
  canvasDoc.undo();
}

export function redoCanvas() {
  canvasDoc.redo();
}

/**
 * Double-click an image card → Image Editor (Project Art, texture, or URL source).
 */
export function openCanvasImageInEditor(canvasItem, { registry = null } = {}) {
  if (!canvasItem || canvasItem.type !== 'image') {
    setCanvasMessage('That card is not an image.');
    return false;
  }
  let source = null;
  if (canvasItem.artItemId) {
    const artState = getProjectArtState();
    const art = artState.library?.items?.find((x) => x.id === canvasItem.artItemId)
      || artState.externalItemsById?.[canvasItem.artItemId]
      || null;
    if (!art) {
      setCanvasMessage('Could not find that Project Art image.');
      return false;
    }
    source = imageSourceFromProjectArt(art, projectArtFullImageUrl(art) || null);
  } else if (canvasItem.textureAssetId && registry) {
    source = imageSourceFromAsset(findAsset(registry, canvasItem.textureAssetId));
  } else if (canvasItem.sourceUrl) {
    const fileName = String(canvasItem.title || 'image.png').replace(/[^\w.-]+/g, '_') || 'image.png';
    source = {
      url: canvasItem.sourceUrl,
      name: canvasItem.title || 'Whiteboard image',
      fileName: /\.\w+$/.test(fileName) ? fileName : `${fileName}.png`,
      mime: 'image/png',
      origin: 'openart',
    };
  }
  if (!source?.url) {
    setCanvasMessage('That image cannot be opened in the Image Editor.');
    return false;
  }
  const ok = editImage(source);
  if (!ok) {
    setCanvasMessage('That image cannot be opened in the Image Editor.');
    return false;
  }
  return true;
}
