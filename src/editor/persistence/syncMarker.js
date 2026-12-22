/**
 * Remembers, across reloads, whether a localStorage copy has reached the disk file.
 * 'unsaved' means the browser copy is newer and must win over what the disk returns.
 */
export function readSyncMarker(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSyncMarker(key, saved) {
  try {
    localStorage.setItem(key, saved ? 'saved' : 'unsaved');
  } catch {
    /* storage blocked or full: the queued write still runs */
  }
}
