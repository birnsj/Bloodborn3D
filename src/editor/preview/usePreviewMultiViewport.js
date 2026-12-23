import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPreviewViewportPrefs,
  savePreviewViewportPrefs,
} from './previewMultiViewport.js';
import { clampViewportPrefs } from '../viewport/viewportPrefs.js';
import { resetPaneCameraView } from '../viewport/viewportCameras.js';
import { prefsWithSharedLayout, useSharedViewportLayout } from '../viewport/sharedViewportLayout.js';

/**
 * Prefs + shell size for preview multi-pane (Characters / Animation / Skybox).
 * @param {string|null|undefined} storageKey from PREVIEW_VIEWPORT_STORAGE
 */
export function usePreviewMultiViewport(storageKey) {
  const enabled = Boolean(storageKey);
  const [prefs, setPrefsState] = useState(() => (
    enabled ? prefsWithSharedLayout(loadPreviewViewportPrefs(storageKey)) : null
  ));
  const [prefsKey, setPrefsKey] = useState(storageKey || null);
  const [shell, setShell] = useState({ width: 1, height: 1 });
  const shellRef = useRef(null);
  const live = useRef({
    prefs: enabled ? prefsWithSharedLayout(loadPreviewViewportPrefs(storageKey)) : null,
    persist: null,
  });

  // Reload when the storage key flips (Characters ↔ Animation share the host).
  if ((storageKey || null) !== prefsKey) {
    const next = enabled ? prefsWithSharedLayout(loadPreviewViewportPrefs(storageKey)) : null;
    setPrefsKey(storageKey || null);
    setPrefsState(next);
  }

  useEffect(() => {
    live.current.prefs = prefs;
  }, [prefs]);

  const setPrefs = useCallback((next) => {
    if (!storageKey) return;
    const value = typeof next === 'function' ? next(live.current.prefs) : next;
    const clamped = savePreviewViewportPrefs(value, storageKey);
    live.current.prefs = clamped;
    setPrefsState(clamped);
  }, [storageKey]);

  useSharedViewportLayout(setPrefs);

  useEffect(() => {
    live.current.persist = setPrefs;
  }, [setPrefs]);

  /** Stable accessors for the Three.js host (no React refs crossed into render). */
  const hostAccess = useMemo(() => ({
    getPrefs: () => live.current.prefs,
    setLivePrefs: (next) => { live.current.prefs = next; },
    persistPrefs: (next) => {
      live.current.prefs = next;
      live.current.persist?.(next);
    },
  }), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const el = shellRef.current;
    if (!el) return undefined;
    const measure = () => {
      setShell({
        width: Math.max(1, el.clientWidth || 1),
        height: Math.max(1, el.clientHeight || 1),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled, prefs?.layoutMode]);

  const onResetCamera = useCallback((paneId) => {
    setPrefs((prev) => {
      if (!prev) return prev;
      const panes = (prev.panes || []).map((p) => (
        p.id === paneId ? resetPaneCameraView(p) : p
      ));
      return clampViewportPrefs({ ...prev, panes, activePaneId: paneId || prev.activePaneId });
    });
  }, [setPrefs]);

  const onChangePrefs = useCallback((next) => {
    const current = live.current.prefs;
    const panes = (next.panes || []).map((p, i) => {
      const fromLive = current?.panes?.[i];
      if (!fromLive || fromLive.id !== p.id) return p;
      // Cam mode change brings a new home pose — do not keep the previous eye.
      if (p.cameraMode !== fromLive.cameraMode) return p;
      return {
        ...p,
        position: fromLive.position,
        target: fromLive.target,
        frustumSize: fromLive.frustumSize,
      };
    });
    setPrefs({ ...next, panes });
  }, [setPrefs]);

  const onActivatePane = useCallback((id) => {
    setPrefs((p) => (p ? { ...p, activePaneId: id } : p));
  }, [setPrefs]);

  return {
    enabled,
    prefs,
    setPrefs,
    hostAccess,
    shellRef,
    shellWidth: shell.width,
    shellHeight: shell.height,
    onActivatePane,
    onResetCamera,
    onChangePrefs,
  };
}
