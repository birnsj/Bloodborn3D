/**
 * Docked tab × and the tab menu close through Dockview's panel.api.close(),
 * which skips our close helpers. Intercept those paths so a dirty asset editor
 * asks first and does not write unless the user chooses Save.
 */

import { closeDockPanel } from './dockLayout.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';

async function closePanelsInOrder(api, panels) {
  for (const panel of panels) {
    const result = closeDockPanel(api, panel);
    if (result && typeof result.then === 'function' && !(await result)) return false;
  }
  return true;
}

/** Tab menu Close / Close Others / Close All, prompting dirty asset editors. */
export function assetTabContextMenuItems(api, panel) {
  const groupPanels = () => [...(panel?.group?.panels || [])];
  return [
    'float',
    'popout',
    'separator',
    {
      label: 'Close',
      action: () => { void closeDockPanel(api, panel); },
    },
    {
      label: 'Close Others',
      action: () => { void closePanelsInOrder(api, groupPanels().filter((item) => item !== panel)); },
    },
    {
      label: 'Close All',
      action: () => { void closePanelsInOrder(api, groupPanels()); },
    },
  ];
}

/**
 * Capture the docked tab × before Dockview closes the panel.
 * @returns {() => void}
 */
export function attachAssetTabClose(api, host) {
  if (!api || !host?.addEventListener) return () => {};
  const onClick = (event) => {
    const action = event.target?.closest?.('.dv-default-tab-action');
    if (!action || !host.contains(action)) return;
    const id = action.closest?.('.dv-tab')?.dataset?.tabPanelId;
    if (!id || !assetEditorNeedsClosePrompt(id)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const panel = api.getPanel?.(id);
    if (panel) void closeDockPanel(api, panel);
  };
  host.addEventListener('click', onClick, true);
  return () => host.removeEventListener('click', onClick, true);
}
