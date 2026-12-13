/**
 * Open Play in a separate browser window at a fixed resolution.
 * Level snapshot is handed off via sessionStorage + localStorage (same-origin).
 */

import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { loadPreviewQuality } from '../renderQualityPrefs.js';
import {
  PLAY_WINDOW_STORAGE_PREFIX,
  prunePlayWindowPayloads,
  removePlayWindowPayload,
  storePlayWindowPayload,
} from '../../player/playWindowPayload.js';
import {
  outerSizeForClientArea,
  resizePlayWindowToClient,
} from '../../player/playWindowSize.js';
import {
  PLAY_WINDOW_FULL_ID,
  resolvePlayWindowTarget,
} from './playWindowPresets.js';

export { PLAY_WINDOW_STORAGE_PREFIX };
/** @deprecated Unique names are used per session so size features apply. */
export const PLAY_WINDOW_NAME = 'bloodbound-play';

let activeSession = null;

/**
 * The Play window loads assets (materials, controllers…) from disk, not from editor memory,
 * so it cannot show unsaved library edits. Returns a short status suffix naming them, or ''.
 * @param {string[]} dirtyLabels labels of dirty Save All modules (the level itself excluded)
 */
export function unsavedAssetsPlayNotice(dirtyLabels = []) {
  const labels = (Array.isArray(dirtyLabels) ? dirtyLabels : []).filter(Boolean);
  if (!labels.length) return '';
  return ` · unsaved ${labels.join(', ')} not shown (Play window uses saved assets)`;
}

function clampToScreen(width, height) {
  const availW = Number(window.screen?.availWidth) || width;
  const availH = Number(window.screen?.availHeight) || height;
  const w = Math.max(320, Math.min(Math.round(width), availW));
  const h = Math.max(240, Math.min(Math.round(height), availH));
  return { width: w, height: h };
}

export function getExternalPlaySession() {
  return activeSession;
}

export function isExternalPlayActive() {
  if (!activeSession?.window) return false;
  if (activeSession.window.closed) {
    clearExternalPlaySession();
    return false;
  }
  return true;
}

export function clearExternalPlaySession() {
  if (activeSession?.pollId) {
    clearInterval(activeSession.pollId);
  }
  if (activeSession?.id) removePlayWindowPayload(activeSession.id);
  activeSession = null;
}

/**
 * Close the Play popup if open.
 * @returns {boolean} true if a session was closed
 */
export function closeExternalPlayWindow() {
  const session = activeSession;
  if (!session) return false;
  try {
    if (session.window && !session.window.closed) session.window.close();
  } catch { /* ignore */ }
  clearExternalPlaySession();
  return true;
}

/**
 * @param {{
 *   world: object,
 *   settings?: object,
 *   levelName?: string,
 *   onClosed?: () => void,
 * }} opts
 * @returns {{ id: string, width: number, height: number, label: string }|null}
 *   null when preset is Full Viewport (caller should Play in editor).
 */
export function openExternalPlayWindow({
  world,
  settings = {},
  levelName = 'untitled',
  onClosed = null,
} = {}) {
  const target = resolvePlayWindowTarget(settings);
  if (target.full || target.presetId === PLAY_WINDOW_FULL_ID) {
    return null;
  }
  if (!world) throw new Error('No level loaded');

  closeExternalPlayWindow();

  // Payload keeps the authored client size even when the OS window is clamped.
  const estimatedOuter = outerSizeForClientArea(
    {
      innerWidth: target.width,
      innerHeight: target.height,
      outerWidth: target.width,
      outerHeight: target.height,
    },
    target.width,
    target.height,
  );
  const outer = clampToScreen(estimatedOuter.width, estimatedOuter.height);
  const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const key = `${PLAY_WINDOW_STORAGE_PREFIX}${id}`;
  const levelData = serializeLevel(world);
  prunePlayWindowPayloads();
  try {
    storePlayWindowPayload(id, {
      levelData,
      // The preview window follows the editor's Preview quality, not the project default.
      quality: loadPreviewQuality(),
      levelName: String(levelName || 'untitled').replace(/\.json$/i, ''),
      width: target.width,
      height: target.height,
      label: target.label,
      createdAt: Date.now(),
    });
  } catch (err) {
    throw new Error(`Could not prepare Play window payload: ${err.message || err}`);
  }

  const left = Math.max(0, Math.round(((window.screen?.availWidth || outer.width) - outer.width) / 2));
  const top = Math.max(0, Math.round(((window.screen?.availHeight || outer.height) - outer.height) / 2));
  const features = [
    'popup=yes',
    `width=${outer.width}`,
    `height=${outer.height}`,
    `left=${left}`,
    `top=${top}`,
    'menubar=no',
    'toolbar=no',
    'location=no',
    'status=no',
    // Keep fixed presets from being dragged to full-screen size.
    'resizable=no',
  ].join(',');

  const url = `/play-window.html?id=${encodeURIComponent(id)}`;
  // Unique name each time — reusing one name ignores size features and can leave
  // a prior full-monitor (~1600) shell when opening a 1080 preset.
  const win = window.open(url, `bloodbound-play-${id}`, features);
  if (!win) {
    removePlayWindowPayload(id);
    throw new Error('Pop-up blocked. Allow pop-ups to Play in a window.');
  }

  try {
    win.focus();
    // Size the client area to the preset (not the monitor). A 1080 preset must
    // stay ~1080 tall on a 1600 display unless This monitor / Full is selected.
    resizePlayWindowToClient(win, target.width, target.height);
    win.moveTo?.(left, top);
  } catch { /* ignore */ }

  const pollId = setInterval(() => {
    if (!activeSession || activeSession.id !== id) {
      clearInterval(pollId);
      return;
    }
    if (activeSession.window?.closed) {
      clearExternalPlaySession();
      onClosed?.();
    }
  }, 400);

  activeSession = {
    id,
    key,
    window: win,
    pollId,
    width: target.width,
    height: target.height,
    label: target.label,
    onClosed,
  };

  return {
    id,
    width: target.width,
    height: target.height,
    label: target.label,
  };
}
