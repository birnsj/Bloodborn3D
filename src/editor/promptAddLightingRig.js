import { worldHasLightingRig } from './starterLightingRig.js';

/**
 * Confirm, then add starter Lighting Rig + procedural sky via the provided APIs.
 * @returns {Promise<object|null>} folder actor, or null if cancelled / blocked
 */
export async function promptAddLightingRig({
  world,
  mode,
  gridSize = 25,
  confirm,
  alert,
  addStarterLightingRig,
}) {
  if (!world || mode === 'play') return null;
  if (typeof addStarterLightingRig !== 'function') return null;

  if (worldHasLightingRig(world)) {
    await alert?.(
      'This map already has a Lighting Rig. Delete the existing folder first if you want to recreate it.',
      { title: 'Lighting Rig' },
    );
    return null;
  }

  const ok = await confirm?.(
    'Add a starter Lighting Rig?\n\nCreates a Lighting Rig folder (Directional Sun + Hemisphere Fill) and sets a procedural sky.\n\nThis is not a drag-and-drop place tool — it inserts the rig into the level immediately.',
    {
      title: 'Add Lighting Rig',
      confirmLabel: 'Add Lighting Rig',
      cancelLabel: 'Cancel',
    },
  );
  if (!ok) return null;

  return addStarterLightingRig({ gridSize }) || null;
}

export { worldHasLightingRig };
