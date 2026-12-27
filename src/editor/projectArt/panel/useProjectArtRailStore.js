import { useEffect, useRef, useState } from 'react';
import {
  getProjectArtState,
  projectArtBootstrap,
  refreshExternalLibraries,
  subscribeProjectArt,
} from '../projectArtStore.js';

/**
 * Live Project Art state for a side rail: loads the library once and rescans external
 * libraries when the window gets focus again.
 */
export function useProjectArtRailStore(notify) {
  const [store, setStore] = useState(() => getProjectArtState());
  const loadedRef = useRef(false);

  useEffect(() => subscribeProjectArt(setStore), []);
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    projectArtBootstrap().catch((err) => notify(err.message));
  }, [notify]);
  useEffect(() => {
    refreshExternalLibraries().catch(() => {});
    const onFocus = () => { refreshExternalLibraries().catch(() => {}); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  return store;
}
