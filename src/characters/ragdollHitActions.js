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
 * 8-way compass for the inspector force pad (not random / drop).
 * World (preview face-on from −Z): forward = +Z (knock away from camera into
 * the scene); left = −X / right = +X (matches screen ← / → and character left / right).
 */
export const RAGDOLL_FORCE_DIRECTIONS = Object.freeze([
  Object.freeze({
    id: 'forwardLeft',
    label: 'Forward-left',
    arrow: '↖',
    title: 'Forward-left (−X +Z)',
    col: 1,
    row: 1,
  }),
  Object.freeze({
    id: 'forward',
    label: 'Forward',
    arrow: '↑',
    title: 'Forward (+Z, away from camera)',
    col: 2,
    row: 1,
  }),
  Object.freeze({
    id: 'forwardRight',
    label: 'Forward-right',
    arrow: '↗',
    title: 'Forward-right (+X +Z)',
    col: 3,
    row: 1,
  }),
  Object.freeze({
    id: 'left',
    label: 'Left',
    arrow: '←',
    title: 'Left (−X)',
    col: 1,
    row: 2,
  }),
  Object.freeze({
    id: 'right',
    label: 'Right',
    arrow: '→',
    title: 'Right (+X)',
    col: 3,
    row: 2,
  }),
  Object.freeze({
    id: 'backLeft',
    label: 'Back-left',
    arrow: '↙',
    title: 'Back-left (−X −Z)',
    col: 1,
    row: 3,
  }),
  Object.freeze({
    id: 'back',
    label: 'Back',
    arrow: '↓',
    title: 'Back (−Z, toward camera)',
    col: 2,
    row: 3,
  }),
  Object.freeze({
    id: 'backRight',
    label: 'Back-right',
    arrow: '↘',
    title: 'Back-right (+X −Z)',
    col: 3,
    row: 3,
  }),
]);

/** Center pad cell — gravity collapse, no horizontal shove. */
export const RAGDOLL_FORCE_DROP = Object.freeze({
  id: 'drop',
  label: 'Drop',
  arrow: '●',
  title: 'Drop (no horizontal shove)',
  col: 2,
  row: 2,
});

/** Directed aims only (excludes random / drop) — used when resolving random. */
export const RAGDOLL_DIRECTED_AIMS = Object.freeze(
  RAGDOLL_FORCE_DIRECTIONS.map((d) => d.id),
);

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
 * Pick a concrete aim for deliverShove when the pad has no direction (random).
 * Prefer continuous XZ in resolveDeathImpulse for natural variety; this remains
 * for callers that still want a compass cell.
 * @returns {string}
 */
export function pickRandomDirectedAim(rng = Math.random) {
  const list = RAGDOLL_DIRECTED_AIMS;
  const i = Math.floor(Number(rng()) * list.length) % list.length;
  return list[i] || 'forward';
}

/**
 * Weighted body parts for natural random deaths (hips/chest dominate).
 * @type {ReadonlyArray<{ id: string, weight: number }>}
 */
export const RAGDOLL_RANDOM_TARGET_WEIGHTS = Object.freeze([
  Object.freeze({ id: 'hips', weight: 36 }),
  Object.freeze({ id: 'chest', weight: 24 }),
  Object.freeze({ id: 'head', weight: 12 }),
  Object.freeze({ id: 'leftArm', weight: 5 }),
  Object.freeze({ id: 'rightArm', weight: 5 }),
  Object.freeze({ id: 'leftHand', weight: 3 }),
  Object.freeze({ id: 'rightHand', weight: 3 }),
  Object.freeze({ id: 'leftLeg', weight: 4 }),
  Object.freeze({ id: 'rightLeg', weight: 4 }),
  Object.freeze({ id: 'leftFoot', weight: 2 }),
  Object.freeze({ id: 'rightFoot', weight: 2 }),
]);

/**
 * @param {() => number} [rng]
 * @returns {string}
 */
export function pickWeightedRagdollImpulseTarget(rng = Math.random) {
  const list = RAGDOLL_RANDOM_TARGET_WEIGHTS;
  let total = 0;
  for (const row of list) total += row.weight;
  let roll = Math.max(0, Number(rng())) * total;
  for (const row of list) {
    roll -= row.weight;
    if (roll <= 0) return row.id;
  }
  return list[0]?.id || 'hips';
}

function jitterAround(value, span, min, max, rng) {
  const base = Number(value);
  const n = Number.isFinite(base) ? base : min;
  const next = n + (Number(rng()) - 0.5) * 2 * span;
  return Math.min(max, Math.max(min, next));
}

/**
 * Natural random death setup for the Random button: clear pad aim, pick a
 * weighted body part, mild Force / up / torque jitter (joint limits unchanged).
 * Does not fire the hit — Apply does that.
 * @param {object} current
 * @param {() => number} [rng]
 * @returns {object}
 */
export function randomizeNaturalRagdollDeath(current = {}, rng = Math.random) {
  const src = current && typeof current === 'object' ? current : {};
  const strength = jitterAround(src.impulseStrength ?? 0.12, 0.04, 0.04, 0.55, rng);
  const up = jitterAround(src.impulseUpBias ?? 0.12, 0.06, 0.02, 0.35, rng);
  const torque = jitterAround(src.torqueStrength ?? 0.0015, 0.0012, 0.0005, 0.006, rng);
  return {
    impulseAim: 'random',
    impulseTarget: pickWeightedRagdollImpulseTarget(rng),
    impulseStrength: Math.round(strength * 100) / 100,
    impulseUpBias: Math.round(up * 100) / 100,
    torqueStrength: Math.round(torque * 10000) / 10000,
  };
}
