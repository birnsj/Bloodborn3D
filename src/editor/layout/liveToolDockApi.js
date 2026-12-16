/**
 * Live workspace tool-dock API.
 * Survives React Strict Mode / Fast Refresh cases where Dockview onReady is
 * one-shot and toolDockApiRef was cleared by an unmount cleanup while the
 * dock is still on screen (Particles opens, but Characters cannot close it).
 */

let liveApi = null;

export function setLiveToolDockApi(api) {
  liveApi = api || null;
}

export function getLiveToolDockApi() {
  return liveApi;
}

/** Clear only when this caller still owns the live binding. */
export function clearLiveToolDockApiIf(api) {
  if (liveApi === api) liveApi = null;
}
