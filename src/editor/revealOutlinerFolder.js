/** Ask the Scene Outliner to open, select, and scroll to a folder. */
export const REVEAL_OUTLINER_FOLDER_EVENT = 'bb:reveal-outliner-folder';

let pendingFolderId = null;

export function requestRevealOutlinerFolder(folderId) {
  if (!folderId) return;
  pendingFolderId = String(folderId);
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REVEAL_OUTLINER_FOLDER_EVENT, {
    detail: { folderId: pendingFolderId },
  }));
}

export function takePendingOutlinerFolderReveal() {
  const id = pendingFolderId;
  pendingFolderId = null;
  return id;
}

export function peekPendingOutlinerFolderReveal() {
  return pendingFolderId;
}
