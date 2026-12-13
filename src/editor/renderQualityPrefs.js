/**
 * The editor's "Preview quality": which render quality preset the viewport and Play use while
 * working. It is a per-user editor preference, not project data (the project's own default lives
 * in Game Settings -> Default Quality). Null means Auto: Ultra while editing, High in Play.
 */
import { normalizeRenderQualityId } from '../core/renderQuality.js';

export const PREVIEW_QUALITY_STORAGE_KEY = 'bloodbound.previewQuality';
/** Fired on window after the preference changes, so the toolbar button and the dialog stay in step. */
export const PREVIEW_QUALITY_CHANGED_EVENT = 'bloodbound:previewQualityChanged';

/** @returns {string|null} a quality id, or null for Auto */
export function loadPreviewQuality() {
  try {
    return normalizeRenderQualityId(localStorage.getItem(PREVIEW_QUALITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** @param {string|null} id a quality id, or null for Auto */
export function savePreviewQuality(id) {
  const next = normalizeRenderQualityId(id);
  try {
    if (next) localStorage.setItem(PREVIEW_QUALITY_STORAGE_KEY, next);
    else localStorage.removeItem(PREVIEW_QUALITY_STORAGE_KEY);
  } catch {
    /* storage unavailable: the choice lasts for this session only */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PREVIEW_QUALITY_CHANGED_EVENT, { detail: next }));
  }
  return next;
}
