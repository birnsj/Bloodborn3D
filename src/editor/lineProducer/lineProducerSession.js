/**
 * Scan session for Line Producer. A later project switch drops in-flight results.
 */
import { scanLineProducerRegistry } from '../../assets/lineProducerScan.js';

export function createLineProducerSession() {
  let projectId = '';
  let projectName = '';
  let rows = [];
  let scanToken = 0;
  let error = '';
  let scanning = false;
  const listeners = new Set();
  let current = {
    projectId,
    projectName,
    rows,
    error,
    scanToken,
    scanning,
  };

  const emit = () => {
    current = {
      projectId,
      projectName,
      rows,
      error,
      scanToken,
      scanning,
    };
    for (const listener of listeners) listener();
  };

  const snapshot = () => current;

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: snapshot,
    setProject(nextId, nextName = '') {
      const id = String(nextId || '');
      if (id === projectId && String(nextName || '') === projectName) return false;
      projectId = id;
      projectName = String(nextName || '');
      rows = [];
      error = '';
      scanning = false;
      scanToken += 1;
      emit();
      return true;
    },
    /**
     * Apply a completed scan only when it still belongs to the active project.
     * @returns {boolean}
     */
    applyScan({ token, projectId: scanProjectId, registry }) {
      if (token !== scanToken) return false;
      if (String(scanProjectId || '') !== projectId) return false;
      const scanned = scanLineProducerRegistry(registry);
      rows = scanned.rows;
      error = '';
      scanning = false;
      emit();
      return true;
    },
    beginScan() {
      scanToken += 1;
      error = '';
      scanning = true;
      emit();
      return { token: scanToken, projectId };
    },
    failScan(token, message) {
      if (token !== scanToken) return false;
      error = String(message || 'Scan failed');
      scanning = false;
      emit();
      return true;
    },
    clear() {
      rows = [];
      error = '';
      scanning = false;
      scanToken += 1;
      emit();
    },
  };
}
