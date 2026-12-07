/**
 * Promise API for the destination dialog. The host in AiAssetsWorkspace renders the UI.
 * Callers only ask for a folder; cancel resolves to null.
 */

let opener = null;

export function registerAiAssetDestinationOpener(fn) {
  opener = fn;
  return () => {
    if (opener === fn) opener = null;
  };
}

export function pickAiAssetDestination(request) {
  if (!opener) {
    return Promise.reject(new Error('AI asset destination dialog is not mounted'));
  }
  return opener(request);
}
