/**
 * Sky Works Preview opens as one perspective pane. The layout buttons still
 * switch to the other viewports for the rest of that open session.
 */
import { orientPaneToCameraMode } from '../viewport/viewportCameras.js';
import { skyScenePreviewHomePose } from './skyScenePreviewLookHelpers.js';

/**
 * @param {object|null|undefined} prefs
 * @param {{ skyScene?: boolean }} [options]
 * @returns {object|null|undefined} prefs (same reference when already open)
 */
export function skyWorksPreviewOpenPrefs(prefs, { skyScene = false } = {}) {
  if (!prefs?.panes?.length) return prefs;
  const first = prefs.panes[0];
  const needsPerspective = first.cameraMode !== 'perspective';
  const needsSingle = prefs.layoutMode !== 'single'
    || Boolean(prefs.maximizedPaneId)
    || Boolean(prefs.activePaneId && prefs.activePaneId !== first.id);
  if (!needsPerspective && !needsSingle) return prefs;

  let pane0 = first;
  if (needsPerspective) {
    pane0 = orientPaneToCameraMode(first, 'perspective');
    if (skyScene) {
      const home = skyScenePreviewHomePose('perspective');
      pane0 = {
        ...pane0,
        position: [...home.position],
        target: [...home.target],
        frustumSize: home.frustumSize,
      };
    }
  }

  return {
    ...prefs,
    layoutMode: 'single',
    maximizedPaneId: null,
    maximizeRestore: null,
    activePaneId: pane0.id,
    panes: prefs.panes.map((pane, index) => (index === 0 ? pane0 : pane)),
  };
}
