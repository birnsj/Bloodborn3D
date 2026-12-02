/**
 * One-shot "open this floating panel" requests.
 *
 * Panels such as the Material Editor live in the Level dock, which only exists
 * while the Level workspace is showing. A button in another workspace records
 * the request here, switches to Level, and LevelDockWorkspace opens the panel
 * once its dock is ready.
 */
import { useSyncExternalStore } from 'react';

let request = null;
const listeners = new Set();

function emit() {
  for (const fn of listeners) fn();
}

export function requestPanelOpen(next) {
  request = { ...next, seq: (request?.seq || 0) + 1 };
  emit();
}

export function consumePanelOpenRequest() {
  if (!request) return;
  request = null;
  emit();
}

export function getPanelOpenRequest() {
  return request;
}

export function subscribePanelOpenRequest(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePanelOpenRequest() {
  return useSyncExternalStore(subscribePanelOpenRequest, getPanelOpenRequest, getPanelOpenRequest);
}
