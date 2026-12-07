/**
 * Which image the Edit Image dialog is open on (UI state only; nothing here is saved).
 *
 * source = { url, name, fileName, mime, origin: 'texture' | 'projectArt' | 'openart',
 *            folder?: string, assetId?: string }
 */
import { useSyncExternalStore } from 'react';

let state = { source: null, openedAt: 0 };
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

export function openImageEdit(source) {
  if (!source?.url) throw new Error('No image to edit');
  emit({ source: { ...source }, openedAt: Date.now() });
}

export function closeImageEdit() {
  if (state.source) emit({ source: null, openedAt: 0 });
}

export function useImageEdit() {
  return useSyncExternalStore(subscribeImageEdit, getImageEditState);
}
