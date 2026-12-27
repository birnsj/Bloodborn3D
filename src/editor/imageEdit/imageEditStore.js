/**
 * Which image the Image Editor window is open on (UI state only; nothing here is saved).
 *
 * source = { url, name, fileName, mime, origin: 'texture' | 'projectArt' | 'openart',
 *            folder?: string, assetId?: string }
 *
 * `openedAt` changes on every open (so the window starts a clean session even on the same
 * picture); `closedAt` changes when the editor asks for its window to go away (after Apply to
 * Result, or after the paid upscale hands off to OpenArt).
 */
import { useSyncExternalStore } from 'react';
import { routeAssetChange } from '../persistence/assetCloseGuard.js';

// A counter, not a clock: two opens in the same millisecond must still be two sessions.
let seq = 0;
let state = { source: null, openedAt: 0, closedAt: 0 };
const listeners = new Set();

function emit(next) {
  state = next;
  listeners.forEach((fn) => fn());
}

export function getImageEditState() {
  return state;
}

export function subscribeImageEdit(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Unsaved edits on the open picture are asked about first (see routeAssetChange). */
export function openImageEdit(source) {
  if (!source?.url) throw new Error('No image to edit');
  const next = { ...source };
  return routeAssetChange('imageEditor', () => emit({ ...state, source: next, openedAt: ++seq }));
}

export function closeImageEdit() {
  if (state.source) emit({ source: null, openedAt: 0, closedAt: ++seq });
}

export function useImageEdit() {
  return useSyncExternalStore(subscribeImageEdit, getImageEditState);
}
