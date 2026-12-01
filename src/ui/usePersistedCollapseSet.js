import { useEffect, useState } from 'react';

const STORAGE_PREFIX = 'bloodbound.ui.treeCollapse.';

/**
 * Load collapsed id set + Collapse-All latch from localStorage.
 * Survives workspace switches (panels remount) and browser refresh.
 */
export function loadTreeCollapseState(storageKey) {
  const empty = { collapsed: new Set(), allCollapsed: false };
  if (!storageKey || typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${storageKey}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    const ids = Array.isArray(parsed?.ids) ? parsed.ids.map(String) : [];
    return {
      collapsed: new Set(ids),
      allCollapsed: Boolean(parsed?.allCollapsed),
    };
  } catch {
    return empty;
  }
}

export function saveTreeCollapseState(storageKey, collapsed, allCollapsed) {
  if (!storageKey || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}${storageKey}`,
      JSON.stringify({
        ids: [...(collapsed || [])].map(String),
        allCollapsed: Boolean(allCollapsed),
      }),
    );
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Drop-in for tree Collapse All state that persists across workspace remounts.
 * @param {string} storageKey e.g. `contentBrowser`, `outliner`
 */
export function usePersistedCollapseSet(storageKey) {
  const [collapsed, setCollapsed] = useState(
    () => loadTreeCollapseState(storageKey).collapsed,
  );
  const [allCollapsed, setAllCollapsed] = useState(
    () => loadTreeCollapseState(storageKey).allCollapsed,
  );

  useEffect(() => {
    saveTreeCollapseState(storageKey, collapsed, allCollapsed);
  }, [storageKey, collapsed, allCollapsed]);

  return {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  };
}
