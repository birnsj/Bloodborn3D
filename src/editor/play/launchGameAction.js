/**
 * Shared Launch Game entry for toolbar + menus.
 */
import { openLaunchGameWindow } from './launchGameWindow.js';

/**
 * @param {{
 *   alert?: (message: string, opts?: object) => Promise<unknown>|unknown,
 *   editorSettings?: object,
 *   levels?: string[]|null,
 *   setStatus?: (text: string) => void,
 * }} opts
 */
export async function launchGameFromEditor({
  alert,
  editorSettings = {},
  levels = null,
  setStatus,
} = {}) {
  try {
    const result = await openLaunchGameWindow({
      editorSettings,
      levels,
    });
    const label = result.levelName || result.startingMap || 'Starting Map';
    setStatus?.(`Launch Game · ${label}`);
    return result;
  } catch (err) {
    const message = err?.message || String(err);
    if (alert) {
      await alert(message, { title: 'Launch Game' });
    }
    throw err;
  }
}
