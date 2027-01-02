/**
 * What has to happen around File → Create / Open Project so nothing is lost and nothing made for
 * one project is written into the other.
 */
import { fetchProjectBusy } from '../../io/projectsClient.js';
import { canvasDoc, resetCanvasEditorUi } from '../canvas/canvasStore.js';
import { discardAllMaterialDrafts } from '../details/materialDraftStore.js';
import { closeAllWorkspaceToolPanels } from '../layout/dockLayout.js';
import { listDirtySaveAllModules } from '../saveAllRegistry.js';
import { resetVideoEditorUi, sequenceDoc } from '../videoEditor/videoEditorStore.js';
import { allowAllAssetChanges } from './assetCloseGuard.js';
import { flushDiskSaves } from './diskSaveQueue.js';
import { listProjectWork } from './projectWork.js';

/** Project drafts that can be dirty with no editor window open to ask about them. */
const WINDOWLESS_DRAFTS = ['details-material-drafts', 'canvas', 'videoEditor'];

/** Let editors that were just saved or reverted re-render before reading their dirty flags. */
const settleEditors = () => new Promise((resolve) => { setTimeout(resolve, 50); });

/**
 * Ask about running work and unsaved work. Resolves true when the project may be switched.
 */
export async function allowProjectSwitch({
  actionLabel,
  confirmDiscardChanges,
  alert,
  unsavedClose,
  fetchBusy = fetchProjectBusy,
  settle = settleEditors,
}) {
  const warn = (message) => alert(message, { title: 'Project not switched', tone: 'warning' });
  const blockedByWork = async () => {
    let onServer;
    try {
      onServer = await fetchBusy();
    } catch (err) {
      await warn(`Could not check for running work: ${err.message || err}`);
      return true;
    }
    const running = [...listProjectWork(), ...onServer];
    if (!running.length) return false;
    await warn(
      `These are still running: ${running.join(', ')}. `
      + 'Wait for them to finish or cancel them, then switch.',
    );
    return true;
  };

  if (await blockedByWork()) return false;
  if (!(await confirmDiscardChanges(actionLabel))) return false;
  if (!(await allowAllAssetChanges())) return false;
  await settle();

  const open = listDirtySaveAllModules().filter((m) => WINDOWLESS_DRAFTS.includes(m.id));
  if (open.length) {
    const names = open.map((m) => m.label).join(', ');
    const choice = await unsavedClose(`Unsaved: ${names}. Save before switching projects?`);
    if (choice === 'cancel') return false;
    if (choice === 'save') {
      for (const mod of open) {
        try {
          await mod.save();
        } catch (err) {
          await warn(`${mod.label} was not saved: ${err.message || err}`);
          return false;
        }
      }
    }
  }

  if (!(await flushDiskSaves())) {
    await warn('Some checklist or note changes could not be saved. Try again once they save.');
    return false;
  }
  // The prompts took time; something may have started meanwhile.
  return !(await blockedByWork());
}

/** After the switch: drop drafts and editor windows that belong to the previous project. */
export function resetEditorsForNewProject(dockApis = []) {
  discardAllMaterialDrafts();
  canvasDoc.reset();
  resetCanvasEditorUi();
  sequenceDoc.reset();
  resetVideoEditorUi();
  for (const api of new Set(dockApis)) {
    if (api) closeAllWorkspaceToolPanels(api, { skipPrompt: true });
  }
}
