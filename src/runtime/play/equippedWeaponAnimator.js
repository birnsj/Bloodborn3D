/**
 * First-person equipped weapon clip playback.
 * Reuses engine-neutral Animation clip JSON, the runtime clip bridge, and one THREE.AnimationMixer.
 * Does not write Player.weaponAttach: the mixer binds under the hold and never targets that node.
 */
import * as THREE from 'three';
import { animationDocToThreeClip } from '../animation/clipThreeBridge.js';
import { WEAPON_ANIM_ROOT_NAME, WEAPON_HOLD_NAME } from './equippedWeaponVisuals.js';

const STEP_MAX = 0.1;
const FADE_SEC = 0.08;
const ONE_SHOT_SLOTS = Object.freeze(['fire', 'equip', 'reload', 'holster']);
const SLOT_KEYS = Object.freeze([...ONE_SHOT_SLOTS, 'idle']);

function captureChildLocals(hold) {
  const nodes = [];
  hold.traverse((obj) => {
    if (obj === hold) return;
    nodes.push({
      obj,
      px: obj.position.x,
      py: obj.position.y,
      pz: obj.position.z,
      qx: obj.quaternion.x,
      qy: obj.quaternion.y,
      qz: obj.quaternion.z,
      qw: obj.quaternion.w,
      sx: obj.scale.x,
      sy: obj.scale.y,
      sz: obj.scale.z,
    });
  });
  return nodes;
}

function restoreChildLocals(nodes) {
  for (let i = 0; i < nodes.length; i += 1) {
    const rest = nodes[i];
    const obj = rest.obj;
    obj.position.set(rest.px, rest.py, rest.pz);
    obj.quaternion.set(rest.qx, rest.qy, rest.qz, rest.qw);
    obj.scale.set(rest.sx, rest.sy, rest.sz);
  }
}

function clipId(raw) {
  return String(raw || '').trim();
}

async function loadSlotClip(id, resolveAnimation) {
  if (!id) return null;
  try {
    const doc = await resolveAnimation(id);
    return animationDocToThreeClip(doc);
  } catch {
    return null;
  }
}

/**
 * @param {{
 *   hold: THREE.Object3D|null,
 *   fireAnimationId?: string|null,
 *   equipAnimationId?: string|null,
 *   reloadAnimationId?: string|null,
 *   holsterAnimationId?: string|null,
 *   idleAnimationId?: string|null,
 *   resolveAnimation?: ((id: string) => Promise<object|null>|object|null)|null,
 *   isCurrent?: () => boolean,
 * }} options
 * @returns {Promise<ReturnType<typeof buildWeaponAnimator>|null>}
 */
export async function createEquippedWeaponAnimator({
  hold,
  fireAnimationId = '',
  equipAnimationId = '',
  reloadAnimationId = '',
  holsterAnimationId = '',
  idleAnimationId = '',
  resolveAnimation = null,
  isCurrent = () => true,
} = {}) {
  if (!hold || typeof resolveAnimation !== 'function') return null;
  if (!hold.getObjectByName(WEAPON_ANIM_ROOT_NAME)) return null;
  const ids = {
    fire: clipId(fireAnimationId),
    equip: clipId(equipAnimationId),
    reload: clipId(reloadAnimationId),
    holster: clipId(holsterAnimationId),
    idle: clipId(idleAnimationId),
  };
  if (!ids.fire && !ids.equip && !ids.reload && !ids.holster && !ids.idle) return null;
  const clips = {};
  for (let i = 0; i < SLOT_KEYS.length; i += 1) {
    const slot = SLOT_KEYS[i];
    clips[slot] = await loadSlotClip(ids[slot], resolveAnimation);
    if (!isCurrent()) return null;
  }
  if (!clips.fire && !clips.equip && !clips.reload && !clips.holster && !clips.idle) return null;
  return buildWeaponAnimator({ hold, clips });
}

/** Fire-only helper kept for the original Fire proof tests. */
export async function createEquippedWeaponFireAnimator(options = {}) {
  return createEquippedWeaponAnimator({
    hold: options.hold,
    fireAnimationId: options.fireAnimationId,
    resolveAnimation: options.resolveAnimation,
    isCurrent: options.isCurrent,
  });
}

function buildWeaponAnimator({ hold, clips }) {
  const rest = captureChildLocals(hold);
  const mixer = new THREE.AnimationMixer(hold);
  const actions = {};
  for (let i = 0; i < ONE_SHOT_SLOTS.length; i += 1) {
    const slot = ONE_SHOT_SLOTS[i];
    const clip = clips[slot];
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    actions[slot] = action;
  }
  if (clips.idle) {
    const idle = mixer.clipAction(clips.idle);
    idle.setLoop(THREE.LoopRepeat, Infinity);
    idle.clampWhenFinished = false;
    actions.idle = idle;
  }
  let playing = false;
  let current = null;
  let currentSlot = null;
  let idleAllowed = true;
  let disposed = false;

  function restoreRest() {
    restoreChildLocals(rest);
  }

  function stopAll() {
    try { mixer.stopAllAction(); } catch { /* ignore */ }
  }

  function beginIdle({ fade = false } = {}) {
    const action = actions.idle;
    if (disposed || !idleAllowed || !action) return false;
    const runningOther = Boolean(current && current !== action && current.isRunning());
    if (runningOther && fade) {
      current.fadeOut(FADE_SEC);
    } else {
      stopAll();
      restoreRest();
    }
    action.reset();
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.enabled = true;
    action.play();
    if (fade && runningOther) {
      action.setEffectiveWeight(0);
      action.fadeIn(FADE_SEC);
    } else {
      action.setEffectiveWeight(1);
    }
    current = action;
    currentSlot = 'idle';
    playing = true;
    return true;
  }

  function playSlot(slot) {
    const action = actions[slot];
    if (disposed || !action) return;
    const fromIdle = currentSlot === 'idle' && actions.idle?.isRunning();
    if (slot === 'holster') idleAllowed = false;
    if (slot === 'equip') idleAllowed = true;
    if (fromIdle) {
      actions.idle.fadeOut(FADE_SEC);
      action.reset();
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.enabled = true;
      action.play();
      action.setEffectiveWeight(0);
      action.fadeIn(FADE_SEC);
    } else {
      stopAll();
      restoreRest();
      action.reset();
      action.setEffectiveWeight(1);
      action.play();
    }
    current = action;
    currentSlot = slot;
    playing = true;
  }

  function stopIdleToRest() {
    idleAllowed = false;
    stopAll();
    restoreRest();
    current = null;
    currentSlot = null;
    playing = false;
  }

  return {
    playFire() { playSlot('fire'); },
    playEquip() {
      idleAllowed = true;
      if (actions.equip) playSlot('equip');
      else beginIdle({ fade: false });
    },
    playReload() { playSlot('reload'); },
    playHolster() {
      if (actions.holster) playSlot('holster');
      else stopIdleToRest();
    },
    playIdle() { beginIdle({ fade: currentSlot === 'idle' }); },
    isPlaying() {
      return playing && !disposed && Boolean(currentSlot) && currentSlot !== 'idle';
    },
    getPlayingSlot() {
      if (!playing || disposed || !currentSlot) return null;
      return currentSlot;
    },
    update(dt) {
      if (disposed || !playing) return;
      mixer.update(Math.min(Math.max(Number(dt) || 0, 0), STEP_MAX));
      if (currentSlot === 'idle') return;
      if (!current || !current.isRunning()) {
        const finished = currentSlot;
        if (finished === 'holster') {
          idleAllowed = false;
          current = null;
          currentSlot = null;
          playing = false;
          stopAll();
          restoreRest();
          return;
        }
        if (beginIdle({ fade: false })) return;
        current = null;
        currentSlot = null;
        playing = false;
        restoreRest();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      playing = false;
      current = null;
      currentSlot = null;
      stopAll();
      try { mixer.uncacheRoot(hold); } catch { /* ignore */ }
      for (let i = 0; i < SLOT_KEYS.length; i += 1) {
        const clip = clips[SLOT_KEYS[i]];
        if (clip) {
          try { mixer.uncacheClip(clip); } catch { /* ignore */ }
        }
      }
      restoreRest();
    },
    getDebug() {
      return {
        playing,
        duration: clips.fire?.duration ?? clips.equip?.duration ?? clips.reload?.duration ?? clips.holster?.duration ?? clips.idle?.duration ?? 0,
        holdName: hold.name || WEAPON_HOLD_NAME,
        animRoot: Boolean(hold.getObjectByName(WEAPON_ANIM_ROOT_NAME)),
        slots: {
          fire: Boolean(actions.fire),
          equip: Boolean(actions.equip),
          reload: Boolean(actions.reload),
          holster: Boolean(actions.holster),
          idle: Boolean(actions.idle),
        },
      };
    },
  };
}
