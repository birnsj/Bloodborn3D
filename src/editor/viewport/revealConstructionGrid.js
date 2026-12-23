import { useEffect, useRef } from 'react';
import { setShowGridVisible } from '../layout/measuringRigStore.js';

/** Fired when grid snap turns on so every display can show its construction grid. */
export const SHOW_CONSTRUCTION_GRID_EVENT = 'bb:show-construction-grid';

/** Show the shared preview grid and notify Level / preview pane layouts. */
export function revealConstructionGrid() {
  setShowGridVisible(true);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SHOW_CONSTRUCTION_GRID_EVENT));
}

/** Keep pane `showGrid` in sync when snap turns the construction grid back on. Game View goes off so the grid can draw. */
export function useRevealConstructionGrid(prefs, onChangePrefs) {
  const prefsRef = useRef(prefs);
  const changeRef = useRef(onChangePrefs);
  useEffect(() => {
    prefsRef.current = prefs;
    changeRef.current = onChangePrefs;
  }, [prefs, onChangePrefs]);
  useEffect(() => {
    const onShow = () => {
      const current = prefsRef.current;
      if (!current?.panes?.length) return;
      changeRef.current?.({
        ...current,
        panes: current.panes.map((pane) => ({ ...pane, showGrid: true, gameView: false })),
      });
    };
    window.addEventListener(SHOW_CONSTRUCTION_GRID_EVENT, onShow);
    return () => window.removeEventListener(SHOW_CONSTRUCTION_GRID_EVENT, onShow);
  }, []);
}
