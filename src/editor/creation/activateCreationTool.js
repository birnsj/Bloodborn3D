import { promptAddLightingRig } from '../promptAddLightingRig.js';

/**
 * Handle creation-toolbar click: mode switch, place-arm, or command (Lighting Rig).
 */
export function activateCreationTool(toolDef, {
  mode,
  world,
  gridSize,
  confirm,
  alert,
  addStarterLightingRig,
  setTool,
  placeSessionRef,
}) {
  if (!toolDef || mode !== 'edit') return;
  if (toolDef.action === 'command' && toolDef.command === 'seedLightingRig') {
    void promptAddLightingRig({
      world, mode, gridSize, confirm, alert, addStarterLightingRig,
    });
    return;
  }
  if (toolDef.action === 'mode' && toolDef.tool) {
    setTool(toolDef.tool);
    return;
  }
  // Click-to-arm place tools: next left-click commits at surface under cursor.
  placeSessionRef.current = {
    payload: toolDef,
    armed: true,
    candidateIndex: 0,
  };
}
