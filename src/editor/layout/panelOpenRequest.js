/**
 * One-shot "open this floating panel" requests.
 *
 * Tool panels (Material / Texture / Image / Particle Editor) live in the Level
 * dock or in a live workspace tool dock. A button records the request here when
 * the host dock is not ready yet (or when switching to Level from a placeholder);
 * LevelDockWorkspace / WorkspaceToolDock opens the panel once ready.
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
