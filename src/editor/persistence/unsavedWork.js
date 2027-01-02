/**
 * "Would closing the tab lose anything?" for everything except the level, which has its own guard
 * (useDirtyTracking). Sources: Save All modules, plus probes registered by stores that are not one.
 */
import { listDirtySaveAllModules } from '../saveAllRegistry.js';
import { listDirtyAssetGuards } from './assetCloseGuard.js';

const probes = new Set();

/**
 * @param {() => boolean} probe returns true while it holds unsaved work
 * @returns {() => void} unregister
 */
export function registerUnsavedProbe(probe) {
  probes.add(probe);
  return () => { probes.delete(probe); };
}

/** True when a probe reports work that neither Save All nor an editor window tracks. */
export function hasUnsavedProbeWork() {
  return [...probes].some((probe) => {
    try {
      return !!probe();
    } catch {
      return false;
    }
  });
}

export function hasUnsavedWork() {
  return listDirtySaveAllModules().length > 0
    || listDirtyAssetGuards().length > 0
    || hasUnsavedProbeWork();
}

/**
 * Install the browser's "leave this page?" prompt.
 * @param {{ onLeaving?: () => void }} [options] called when the prompt is shown, to push pending writes
 * @returns {() => void} remove
 */
export function installUnsavedWorkGuard({ onLeaving } = {}) {
  const onBeforeUnload = (event) => {
    if (!hasUnsavedWork()) return;
    onLeaving?.();
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', onBeforeUnload);
  return () => window.removeEventListener('beforeunload', onBeforeUnload);
}
