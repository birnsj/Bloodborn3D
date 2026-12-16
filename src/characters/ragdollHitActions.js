/**
 * Preview-only ragdoll hit profiles for Characters inspector actions.
 * Tuned against the soft death-impulse ceiling (0–0.75 strength units).
 */

export const RAGDOLL_HIT_ACTIONS = Object.freeze([
  Object.freeze({
    id: 'punch',
    label: 'Punch',
    impulseStrength: 0.09,
    torqueStrength: 0.0025,
    impulseUpBias: 0.18,
  }),
  Object.freeze({
    id: 'kick',
    label: 'Kick',
    impulseStrength: 0.16,
    torqueStrength: 0.004,
    impulseUpBias: 0.32,
  }),
  Object.freeze({
    id: 'pistol',
    label: 'Pistol',
    impulseStrength: 0.07,
    torqueStrength: 0.0015,
    impulseUpBias: 0.06,
  }),
  Object.freeze({
    id: 'shotgun',
    label: 'Shotgun',
    impulseStrength: 0.32,
    torqueStrength: 0.014,
    impulseUpBias: 0.42,
  }),
]);

/** Cardinal force directions shown on the inspector arrow pad (not random). */
export const RAGDOLL_FORCE_DIRECTIONS = Object.freeze([
  Object.freeze({ id: 'forward', label: 'Forward', arrow: '↑', title: 'Forward (−Z)' }),
  Object.freeze({ id: 'left', label: 'Left', arrow: '←', title: 'Left (−X)' }),
  Object.freeze({ id: 'right', label: 'Right', arrow: '→', title: 'Right (+X)' }),
  Object.freeze({ id: 'back', label: 'Back', arrow: '↓', title: 'Back (+Z)' }),
]);

export function findRagdollHitAction(id) {
  const key = String(id || '').trim();
  return RAGDOLL_HIT_ACTIONS.find((a) => a.id === key) || null;
}

/** Slider fields written when a hit action is chosen. */
export function ragdollSettingsFromHitAction(action) {
  if (!action) return null;
  return {
    impulseStrength: action.impulseStrength,
    torqueStrength: action.torqueStrength,
    impulseUpBias: action.impulseUpBias,
  };
}
