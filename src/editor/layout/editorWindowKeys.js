import { holdKeysForEditorWindow, registerEditorWindow } from '../ownedMap/ownedMapKeyboardScope.js';
import { WORKSPACE_TOOL_PANEL_IDS } from './workspaceToolDock.js';

/** The panel's window while it is on screen. */
function dockWindow(api, panel) {
  return () => {
    if (api.getPanel(panel.id) !== panel || panel.api?.isVisible === false) return null;
    const group = panel.group?.element;
    const frame = group?.closest('.dv-resize-container') || group;
    return frame && !frame.classList.contains('bb-float-minimized') ? frame : null;
  };
}

/** An editor window that was just opened, raised or restored takes the Level's keys. */
export function holdKeysForDockEditor(api, panel) {
  if (!panel || !WORKSPACE_TOOL_PANEL_IDS.includes(panel.id)) return;
  holdKeysForEditorWindow(panel.id, dockWindow(api, panel));
}

/** Windows brought back by a saved layout count as editor windows, without taking the keys. */
export function noteDockEditorWindows(api) {
  for (const id of WORKSPACE_TOOL_PANEL_IDS) {
    const panel = api?.getPanel?.(id);
    if (panel?.group?.api?.location?.type === 'floating') registerEditorWindow(id, dockWindow(api, panel));
  }
}
