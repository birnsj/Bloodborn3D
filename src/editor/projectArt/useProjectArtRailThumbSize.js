import { useLayoutEffect, useState } from 'react';
import {
  displayProjectArtRailThumbSize,
  loadProjectArtRailThumbSize,
  PROJECT_ART_RAIL_THUMB_MAX,
  projectArtRailFillMax,
  saveProjectArtRailThumbSize,
} from './projectArtRailThumbPrefs.js';

/**
 * Shared left-rail Project Art thumbnail size. When `measureRef` is set, the
 * slider max is the gallery width so the largest size fills the panel.
 * @param {{ current: HTMLElement | null } | null} [measureRef]
 */
export function useProjectArtRailThumbSize(measureRef = null) {
  const [saved, setSaved] = useState(loadProjectArtRailThumbSize);
  const [fillMax, setFillMax] = useState(PROJECT_ART_RAIL_THUMB_MAX);

  useLayoutEffect(() => {
    const el = measureRef?.current;
    if (!el) return undefined;
    const measure = () => {
      setFillMax(projectArtRailFillMax(el.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureRef]);

  const thumbSize = displayProjectArtRailThumbSize(saved, fillMax);
  const onThumbSize = (value) => {
    setSaved(saveProjectArtRailThumbSize(displayProjectArtRailThumbSize(value, fillMax)));
  };
  return [thumbSize, onThumbSize, fillMax];
}
