/**
 * Preview-only ragdoll hit profiles for Characters inspector actions.
 * Tuned against the death-impulse ceiling (0–1.5 strength units).
 */

export const RAGDOLL_HIT_ACTIONS = Object.freeze([
  Object.freeze({
    id: 'punch',
    label: 'Punch',
    impulseStrength: 0.28,
    torqueStrength: 0.006,
    impulseUpBias: 0.25,
  }),
  Object.freeze({
    id: 'kick',
    label: 'Kick',
    impulseStrength: 0.42,
    torqueStrength: 0.01,
    impulseUpBias: 0.38,
  }),
  Object.freeze({
    id: 'pistol',
    label: 'Pistol',
    impulseStrength: 0.22,
    torqueStrength: 0.004,
    impulseUpBias: 0.12,
  }),
  Object.freeze({
    id: 'shotgun',
    label: 'Shotgun',
    // Hard throw — lifts and knocks the body clear of its feet.
    impulseStrength: 1.1,
    torqueStrength: 0.06,
    impulseUpBias: 0.95,
  }),
]);

/**
 * Named XZ aims for schema / presets / resolveDeathImpulse (not a UI pad).
 * World (preview face-on from −Z): forward = +Z; left = −X / right = +X.
 */
export const RAGDOLL_DIRECTED_AIMS = Object.freeze([
  'forwardLeft',
  'forward',
  'forwardRight',
  'left',
  'right',
  'backLeft',
  'back',
  'backRight',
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

/**
 * Pick a named directed aim (schema enum). Prefer continuous XZ in
 * resolveDeathImpulse when impulseAim is `random`.
 * @returns {string}
 */
export function pickRandomDirectedAim(rng = Math.random) {
  const list = RAGDOLL_DIRECTED_AIMS;
  const i = Math.floor(Number(rng()) * list.length) % list.length;
  return list[i] || 'forward';
}
