/**
 * Additive Walk layer for the equipped weapon.
 * The Walk clip's offset from each node's rest pose is added after the main mixer runs,
 * so Fire and Reload keep playing on top of it. `lift` must run before anything else
 * writes those nodes: three.js skips rewriting unchanged values.
 */
import * as THREE from 'three';
import { createLocomotionMemory, LOCOMOTION_DEFAULTS, stepLocomotion } from '../../characters/locomotion.js';
import { WEAPON_ANIM_ROOT_NAME } from './equippedWeaponVisuals.js';

const IDENTITY = new THREE.Quaternion();

function bindTrack(hold, track) {
  let parsed;
  try {
    parsed = THREE.PropertyBinding.parseTrackName(track.name);
  } catch {
    return null;
  }
  const prop = parsed.propertyName;
  if (prop !== 'position' && prop !== 'quaternion' && prop !== 'scale') return null;
  const node = THREE.PropertyBinding.findNode(hold, parsed.nodeName);
  if (!node || node === hold) return null;
  const target = node[prop];
  const rest = target.clone();
  // Whole-gun motion is authored in hold space; undo the Grip alignment so it stays level.
  const toParent = new THREE.Quaternion();
  if (node.name === WEAPON_ANIM_ROOT_NAME) {
    for (let p = node.parent; p && p !== hold; p = p.parent) toParent.premultiply(p.quaternion);
    toParent.invert();
  }
  return {
    prop,
    target,
    rest,
    restInverse: prop === 'quaternion' ? rest.clone().invert() : null,
    toParent,
    fromParent: toParent.clone().invert(),
    base: target.clone(),
    sample: track.createInterpolant(),
  };
}

/**
 * @param {THREE.Object3D} hold
 * @param {THREE.AnimationClip|null} clip
 */
export function createWeaponWalkLayer(hold, clip) {
  if (!hold || !clip || !(clip.duration > 0)) return null;
  const tracks = clip.tracks.map((track) => bindTrack(hold, track)).filter(Boolean);
  if (!tracks.length) return null;

  const memory = createLocomotionMemory();
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  let walking = false;
  let weight = 0;
  let time = 0;
  let applied = false;
  let strength = 1;

  return {
    get weight() { return weight; },
    isWalking() { return walking; },
    setWalking(next) { walking = Boolean(next); },
    setStrength(next) { strength = next; },
    /** @param {{ speed: number, verticalSpeed: number, grounded: boolean }} sample */
    setMotion(sample, dt) {
      const { wanted } = stepLocomotion(memory, sample, {}, dt);
      walking = wanted === 'walk' || wanted === 'run';
    },
    step(dt, allowed) {
      const goal = walking && allowed ? 1 : 0;
      const delta = dt / LOCOMOTION_DEFAULTS.blendSeconds;
      weight = goal > weight ? Math.min(goal, weight + delta) : Math.max(goal, weight - delta);
      time = weight > 0 ? (time + dt) % clip.duration : 0;
    },
    lift() {
      if (!applied) return;
      for (const t of tracks) t.target.copy(t.base);
      applied = false;
    },
    apply() {
      if (weight <= 0) return;
      const w = weight * weight * (3 - 2 * weight) * strength;
      for (const t of tracks) {
        t.base.copy(t.target);
        const s = t.sample.evaluate(time);
        if (t.prop === 'quaternion') {
          q.fromArray(s).premultiply(t.restInverse).premultiply(t.toParent).multiply(t.fromParent);
          q.slerp(IDENTITY, 1 - w);
          t.target.premultiply(q);
        } else if (t.prop === 'position') {
          v.fromArray(s).sub(t.rest).applyQuaternion(t.toParent);
          t.target.addScaledVector(v, w);
        } else {
          v.fromArray(s).sub(t.rest);
          t.target.addScaledVector(v, w);
        }
      }
      applied = true;
    },
  };
}
