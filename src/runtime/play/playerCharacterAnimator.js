/**
 * Plays the player Character's movement clips (idle / walk / run / jump / fall / land) on the mesh shown
 * on the pawn in third-person and isometric Play. It only *reads* what physics did; movement, collision,
 * camera and controller authority are untouched, and no root motion is applied.
 *
 * Reuses the NPC path: Animation documents -> `animationDocToThreeClip` -> one `THREE.AnimationMixer`.
 * Created by `GameRuntime` after the mesh loads; disposed with the Play session. Degrades to the static
 * pose (returns null) when the Character binds no clips, a clip is missing, or the rig does not fit.
 */
import * as THREE from 'three';
import {
  LOCOMOTION_DEFAULTS,
  LOCOMOTION_ONE_SHOT,
  LOCOMOTION_STATES,
  createLocomotionMemory,
  locomotionClipIds,
  normalizeLocomotionSettings,
  resolveAvailableState,
  stepLocomotion,
} from '../../characters/locomotion.js';
import { animationDocToThreeClip } from '../animation/clipThreeBridge.js';

/**
 * Fraction of a clip's tracks that must resolve to a node of the mesh. Meshy retargets always match; an
 * unrelated skeleton matches ~0, so anything under the threshold is treated as an incompatible rig.
 */
export const MIN_RIG_MATCH = 0.5;

/** @returns {{ matched: number, total: number, ratio: number }} */
export function measureRigMatch(clip, root) {
  const names = new Set();
  for (const track of clip.tracks) {
    const parsed = THREE.PropertyBinding.parseTrackName(track.name);
    names.add(parsed.nodeName || '');
  }
  let matched = 0;
  for (const name of names) {
    if (!name) { matched += 1; continue; } // a track on the root itself
    try {
      if (THREE.PropertyBinding.findNode(root, name)) matched += 1;
    } catch { /* unparsable node name counts as unmatched */ }
  }
  const total = names.size;
  return { matched, total, ratio: total ? matched / total : 0 };
}

/** Measured player motion in m/s from the physics world (read only). */
export function samplePlayerMotion(physics) {
  const body = physics?.playerBody;
  if (!body) return { speed: 0, verticalSpeed: 0, grounded: true };
  const v = body.linvel();
  return {
    speed: Math.hypot(v.x, v.z),
    verticalSpeed: v.y,
    grounded: physics.isPlayerGrounded ? physics.isPlayerGrounded() : true,
  };
}

/**
 * @param {{
 *   mesh: THREE.Object3D,
 *   characterDoc: object|null,
 *   resolveAnimation: ((id: string) => Promise<object|null>)|null,
 *   isCurrent?: () => boolean,
 * }} options
 * @returns {Promise<ReturnType<typeof buildAnimator>|null>}
 */
export async function createPlayerCharacterAnimator({
  mesh,
  characterDoc,
  resolveAnimation,
  isCurrent = () => true,
} = {}) {
  const locomotion = normalizeLocomotionSettings(characterDoc?.settings?.locomotion);
  if (!mesh || !locomotion || typeof resolveAnimation !== 'function') return null;

  const ids = locomotionClipIds(locomotion);
  const states = Object.keys(ids);
  if (!states.length) return null;

  const docs = await Promise.all(states.map(async (state) => {
    try { return await resolveAnimation(ids[state]); } catch { return null; }
  }));
  if (!isCurrent()) return null;

  const clips = {};
  const diagnostics = [];
  states.forEach((state, i) => {
    const doc = docs[i];
    if (!doc) { diagnostics.push(`${state}: animation ${ids[state]} could not be loaded`); return; }
    const clip = animationDocToThreeClip(doc);
    if (!clip) { diagnostics.push(`${state}: animation ${ids[state]} has no tracks`); return; }
    const fit = measureRigMatch(clip, mesh);
    if (fit.ratio < MIN_RIG_MATCH) {
      diagnostics.push(`${state}: animation ${ids[state]} does not fit this rig (${fit.matched}/${fit.total} bones found)`);
      return;
    }
    clips[state] = clip;
  });

  if (!Object.keys(clips).length) {
    return { animator: null, diagnostics };
  }
  return { animator: buildAnimator({ mesh, clips, locomotion }), diagnostics };
}

function buildAnimator({ mesh, clips, locomotion }) {
  const cfg = {
    blend: locomotion.blendSeconds ?? LOCOMOTION_DEFAULTS.blendSeconds,
    speed: locomotion.playbackSpeed ?? LOCOMOTION_DEFAULTS.playbackSpeed,
    runSpeedThreshold: locomotion.runSpeedThreshold ?? LOCOMOTION_DEFAULTS.runSpeedThreshold,
  };
  const mixer = new THREE.AnimationMixer(mesh);
  const actions = {};
  for (const state of LOCOMOTION_STATES) {
    const clip = clips[state];
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    if (LOCOMOTION_ONE_SHOT.has(state)) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
    }
    actions[state] = action;
  }
  const has = (state) => Boolean(actions[state]);
  const memory = createLocomotionMemory();
  const landSeconds = clips.land ? Math.min(0.8, clips.land.duration / cfg.speed) : 0.4;

  let current = null;
  let currentState = null;
  let suspended = false;
  let disposed = false;

  function show(state) {
    const next = state ? actions[state] : null;
    if (next === current) return;
    if (!next) {
      // No clip stands in for this state: drop every action, which restores the bind pose.
      mixer.stopAllAction();
      current = null;
      currentState = null;
      return;
    }
    const blend = cfg.blend;
    if (current) {
      if (blend > 0) current.fadeOut(blend); else current.stop();
    }
    // Reset starts the clip from its first frame with no leftover fade from an earlier visit.
    next.reset();
    next.setEffectiveTimeScale(cfg.speed);
    next.setEffectiveWeight(1);
    if (blend > 0 && current) next.fadeIn(blend);
    next.play();
    current = next;
    currentState = state;
  }

  return {
    /** @param {number} dt @param {{ speed: number, verticalSpeed: number, grounded: boolean }} sample */
    update(dt, sample) {
      if (disposed || suspended) return;
      const { wanted, ground } = stepLocomotion(memory, sample, {
        runSpeedThreshold: cfg.runSpeedThreshold,
        hasLandClip: has('land'),
        landSeconds,
      }, dt);
      const state = resolveAvailableState(wanted, has, ground);
      if (state !== currentState) show(state);
      mixer.update(Math.min(Math.max(Number(dt) || 0, 0), 0.1));
    },

    /** Stop driving bones (for a ragdoll hand-off); `resume()` restarts from the current state. */
    suspend() {
      if (disposed || suspended) return;
      suspended = true;
      mixer.stopAllAction();
      current = null;
      currentState = null;
    },
    resume() {
      suspended = false;
    },

    getState() { return currentState; },
    getDebug() {
      return {
        state: currentState,
        wanted: memory.state,
        clips: Object.keys(actions),
        suspended,
      };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      try { mixer.stopAllAction(); } catch { /* ignore */ }
      try { mixer.uncacheRoot(mesh); } catch { /* ignore */ }
      for (const clip of Object.values(clips)) {
        try { mixer.uncacheClip(clip); } catch { /* ignore */ }
      }
      current = null;
      currentState = null;
    },
  };
}
