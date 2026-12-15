/**
 * Session-only Whiteboard mesh previews (before Save to Project Content).
 * Not stored in the canvas JSON.
 */

import { createId } from '../../core/ids.js';

const LISTENERS = new Set();

/** @typedef {{
 *   id: string,
 *   title: string,
 *   providerId: 'tripo' | 'meshy',
 *   modelUrl: string,
 *   aiItemId: string,
 *   x: number,
 *   y: number,
 *   w: number,
 *   h: number,
 *   tripoRelativePath?: string | null,
 *   meshyJobId?: string | null,
 * }} CanvasMeshPreview */

let state = {
  /** @type {CanvasMeshPreview[]} */
  previews: [],
};

function emit() {
  for (const fn of LISTENERS) {
    try { fn(getCanvasMeshPreviewState()); } catch { /* ignore */ }
  }
}

export function getCanvasMeshPreviewState() {
  return state;
}

export function subscribeCanvasMeshPreviews(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/**
 * @param {Omit<CanvasMeshPreview, 'id'> & { id?: string }} partial
 */
export function addCanvasMeshPreview(partial) {
  const preview = {
    id: String(partial.id || '').trim() || createId('cmesh'),
    title: String(partial.title || 'Mesh preview').trim() || 'Mesh preview',
    providerId: partial.providerId === 'meshy' ? 'meshy' : 'tripo',
    modelUrl: String(partial.modelUrl || '').trim(),
    aiItemId: String(partial.aiItemId || '').trim(),
    x: Number.isFinite(partial.x) ? partial.x : 0,
    y: Number.isFinite(partial.y) ? partial.y : 0,
    w: Number.isFinite(partial.w) && partial.w > 40 ? partial.w : 220,
    h: Number.isFinite(partial.h) && partial.h > 40 ? partial.h : 200,
    tripoRelativePath: partial.tripoRelativePath || null,
    meshyJobId: partial.meshyJobId || null,
  };
  if (!preview.modelUrl) return null;
  state = { previews: [...state.previews, preview] };
  emit();
  return preview;
}

export function removeCanvasMeshPreview(id) {
  const drop = String(id || '');
  state = { previews: state.previews.filter((p) => p.id !== drop) };
  emit();
}

export function clearCanvasMeshPreviewsForAi(aiItemId) {
  const id = String(aiItemId || '');
  state = { previews: state.previews.filter((p) => p.aiItemId !== id) };
  emit();
}

export function clearAllCanvasMeshPreviews() {
  state = { previews: [] };
  emit();
}

export function __testResetCanvasMeshPreviews() {
  clearAllCanvasMeshPreviews();
}
