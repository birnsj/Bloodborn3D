/**
 * Promise bridge so non-React pick helpers can open the in-editor file browser.
 */

let pickImpl = null;
let inFlight = null;
let browserOpen = false;

export function setFsBrowserPickOpen(value) {
  browserOpen = Boolean(value);
}

export function isFsBrowserPickOpen() {
  return browserOpen;
}

/** @param {(opts: object) => Promise<{ cancelled: boolean, path: string|null }>} fn */
export function registerFsBrowserPick(fn) {
  pickImpl = fn;
  return () => {
    if (pickImpl === fn) pickImpl = null;
  };
}

export function isFsBrowserPickReady() {
  return typeof pickImpl === 'function';
}

/**
 * @param {{
 *   mode?: 'folder'|'open'|'save',
 *   title?: string,
 *   initialDir?: string,
 *   fileName?: string,
 *   extensions?: string[],
 *   confirmLabel?: string,
 * }} [opts]
 * @returns {Promise<{ cancelled: boolean, path: string|null }>}
 */
export async function pickFsPath(opts = {}) {
  if (inFlight) return inFlight;
  if (typeof pickImpl !== 'function') {
    const err = new Error('File browser is not ready');
    err.code = 'FS_BROWSER_UNAVAILABLE';
    throw err;
  }
  inFlight = Promise.resolve()
    .then(() => pickImpl(opts))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
