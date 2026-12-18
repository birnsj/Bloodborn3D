/**
 * Player locomotion animation: engine-neutral settings and the state selection rule.
 *
 * A Character may bind existing Animation clips to movement states in `settings.locomotion`:
 *
 *   settings.locomotion = {
 *     idleAnimationId, walkAnimationId, runAnimationId,
 *     jumpAnimationId, fallAnimationId, landAnimationId,   // animation document ids (anim_*)
 *     runSpeedThreshold,                                   // m/s; at or above this the character "runs"
 *     blendSeconds,                                        // cross-fade between states
 *     playbackSpeed,                                       // clip time scale
 *   }
 *
 * Every key is optional and the whole object is absent when nothing is set, so existing Character
 * documents are unchanged. Plain data only (no Three.js); the runtime turns it into a mixer.
 * This is not a state-machine editor: the states and the rule below are fixed.
 */

export const LOCOMOTION_STATES = Object.freeze(['idle', 'walk', 'run', 'jump', 'fall', 'land']);

/** state -> settings key (also the reference keys asset dependency tracking understands). */
export const LOCOMOTION_CLIP_KEYS = Object.freeze({
  idle: 'idleAnimationId',
  walk: 'walkAnimationId',
  run: 'runAnimationId',
  jump: 'jumpAnimationId',
  fall: 'fallAnimationId',
  land: 'landAnimationId',
});

/** States that play once and hold their last pose; everything else loops. */
export const LOCOMOTION_ONE_SHOT = Object.freeze(new Set(['jump', 'land']));

export const LOCOMOTION_DEFAULTS = Object.freeze({
  /** Below this horizontal speed (m/s) the character is idle. */
  idleSpeed: 0.15,
  /** At or above this horizontal speed (m/s) the character runs rather than walks. */
  runSpeedThreshold: 3,
  blendSeconds: 0.2,
  playbackSpeed: 1,
  /** Seconds off the ground before the character counts as airborne (hides stair / ledge flicker). */
  airborneDelay: 0.09,
  /** Upward speed (m/s) that starts a jump rather than a fall. */
  jumpUpSpeed: 1.2,
});

function clampNumber(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

/**
 * Sparse, backward-compatible normalisation. Returns null when nothing is configured.
 * @param {unknown} raw
 * @returns {null | Partial<Record<(typeof LOCOMOTION_CLIP_KEYS)[keyof typeof LOCOMOTION_CLIP_KEYS], string> & {
 *   runSpeedThreshold: number, blendSeconds: number, playbackSpeed: number }>}
 */
export function normalizeLocomotionSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const key of Object.values(LOCOMOTION_CLIP_KEYS)) {
    const v = raw[key];
    if (typeof v === 'string' && v.trim()) out[key] = v.trim();
  }
  const run = clampNumber(raw.runSpeedThreshold, 0.2, 50);
  if (run != null) out.runSpeedThreshold = run;
  const blend = clampNumber(raw.blendSeconds, 0, 2);
  if (blend != null) out.blendSeconds = blend;
  const speed = clampNumber(raw.playbackSpeed, 0.1, 4);
  if (speed != null) out.playbackSpeed = speed;
  return Object.keys(out).length ? out : null;
}

/** @returns {Partial<Record<string, string>>} state -> animation id, for the states that are bound. */
export function locomotionClipIds(locomotion) {
  const out = {};
  if (!locomotion) return out;
  for (const state of LOCOMOTION_STATES) {
    const id = locomotion[LOCOMOTION_CLIP_KEYS[state]];
    if (typeof id === 'string' && id) out[state] = id;
  }
  return out;
}

/**
 * Which available state to show when `wanted` has no clip. A missing clip never leaves the character
 * frozen mid-pose when a neighbouring state can stand in; `null` means "no clip at all".
 */
const FALLBACKS = Object.freeze({
  idle: [],
  walk: ['run', 'idle'],
  run: ['walk', 'idle'],
  jump: ['fall'],
  fall: [],
  land: [],
});

/**
 * @param {string} wanted
 * @param {(state: string) => boolean} has
 * @param {string} groundState the grounded movement state for this frame (idle / walk / run)
 */
export function resolveAvailableState(wanted, has, groundState) {
  if (has(wanted)) return wanted;
  for (const alt of FALLBACKS[wanted] || []) {
    if (has(alt)) return alt;
  }
  // Airborne or landing without a dedicated clip: keep showing the ground motion.
  if ((wanted === 'jump' || wanted === 'fall' || wanted === 'land') && groundState !== wanted) {
    return resolveAvailableState(groundState, has, groundState);
  }
  return null;
}

/** @returns {{ airTime: number, wasAirborne: boolean, jumped: boolean, landLeft: number, state: string }} */
export function createLocomotionMemory() {
  return { airTime: 0, wasAirborne: false, jumped: false, landLeft: 0, state: 'idle' };
}

/**
 * The state the character *wants* this frame, from measured motion only (never from input), so the
 * animation always agrees with what physics actually did. Mutates `memory`.
 *
 * @param {ReturnType<typeof createLocomotionMemory>} memory
 * @param {{ speed: number, verticalSpeed: number, grounded: boolean }} sample m/s
 * @param {{ landSeconds?: number, runSpeedThreshold?: number, hasLandClip?: boolean }} [cfg]
 * @param {number} dt seconds
 * @returns {{ wanted: string, ground: string }}
 */
export function stepLocomotion(memory, sample, cfg = {}, dt = 1 / 60) {
  const d = LOCOMOTION_DEFAULTS;
  const step = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
  const runAt = cfg.runSpeedThreshold ?? d.runSpeedThreshold;
  const speed = Math.max(0, Number(sample.speed) || 0);
  const vy = Number(sample.verticalSpeed) || 0;

  const ground = speed < d.idleSpeed ? 'idle' : speed >= runAt ? 'run' : 'walk';

  if (sample.grounded) {
    const wasAir = memory.wasAirborne;
    memory.airTime = 0;
    memory.wasAirborne = false;
    memory.jumped = false;
    if (wasAir && cfg.hasLandClip) memory.landLeft = cfg.landSeconds ?? 0.4;
  } else {
    memory.airTime += step;
    if (memory.airTime >= d.airborneDelay) memory.wasAirborne = true;
    if (vy >= d.jumpUpSpeed) memory.jumped = true;
    memory.landLeft = 0;
  }

  let wanted = ground;
  if (!sample.grounded && memory.wasAirborne) {
    wanted = memory.jumped && vy > 0 ? 'jump' : 'fall';
  } else if (memory.landLeft > 0) {
    memory.landLeft = Math.max(0, memory.landLeft - step);
    wanted = 'land';
  }
  memory.state = wanted;
  return { wanted, ground };
}
