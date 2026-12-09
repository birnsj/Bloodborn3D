import * as THREE from 'three';

/**
 * Mixamo / Meshy clip bone → candidates on the target skeleton (first match wins).
 * Tripo-native uses L_/R_ limbs and Waist/BoneRoot instead of Mixamo names.
 * Tripo Mixamo re-rigs often use the mixamorig* prefix.
 */
export const MIXAMO_CLIP_BONE_CANDIDATES = Object.freeze({
  Hips: Object.freeze(['Hips', 'mixamorigHips', 'BoneRoot', 'Hip', 'Pelvis']),
  Spine: Object.freeze(['Spine', 'mixamorigSpine', 'Waist']),
  Spine01: Object.freeze(['Spine01', 'Spine1', 'mixamorigSpine1', 'mixamorigSpine01']),
  Spine02: Object.freeze(['Spine02', 'Spine2', 'mixamorigSpine2', 'mixamorigSpine02']),
  neck: Object.freeze(['neck', 'Neck', 'NeckTwist01', 'NeckTwist02', 'mixamorigNeck']),
  Neck: Object.freeze(['Neck', 'neck', 'NeckTwist01', 'NeckTwist02', 'mixamorigNeck']),
  Head: Object.freeze(['Head', 'mixamorigHead']),
  LeftShoulder: Object.freeze(['LeftShoulder', 'L_Clavicle', 'mixamorigLeftShoulder']),
  LeftArm: Object.freeze(['LeftArm', 'LeftUpperArm', 'L_Upperarm', 'mixamorigLeftArm']),
  LeftForeArm: Object.freeze(['LeftForeArm', 'LeftLowerArm', 'L_Forearm', 'mixamorigLeftForeArm']),
  LeftHand: Object.freeze(['LeftHand', 'L_Hand', 'mixamorigLeftHand']),
  RightShoulder: Object.freeze(['RightShoulder', 'R_Clavicle', 'mixamorigRightShoulder']),
  RightArm: Object.freeze(['RightArm', 'RightUpperArm', 'R_Upperarm', 'mixamorigRightArm']),
  RightForeArm: Object.freeze(['RightForeArm', 'RightLowerArm', 'R_Forearm', 'mixamorigRightForeArm']),
  RightHand: Object.freeze(['RightHand', 'R_Hand', 'mixamorigRightHand']),
  LeftUpLeg: Object.freeze(['LeftUpLeg', 'LeftUpperLeg', 'L_Thigh', 'mixamorigLeftUpLeg']),
  LeftLeg: Object.freeze(['LeftLeg', 'LeftLowerLeg', 'L_Calf', 'mixamorigLeftLeg']),
  LeftFoot: Object.freeze(['LeftFoot', 'L_Foot', 'mixamorigLeftFoot']),
  LeftToeBase: Object.freeze(['LeftToeBase', 'L_ToeBase', 'mixamorigLeftToeBase']),
  RightUpLeg: Object.freeze(['RightUpLeg', 'RightUpperLeg', 'R_Thigh', 'mixamorigRightUpLeg']),
  RightLeg: Object.freeze(['RightLeg', 'RightLowerLeg', 'R_Calf', 'mixamorigRightLeg']),
  RightFoot: Object.freeze(['RightFoot', 'R_Foot', 'mixamorigRightFoot']),
  RightToeBase: Object.freeze(['RightToeBase', 'R_ToeBase', 'mixamorigRightToeBase']),
});

/**
 * Resolve a clip track bone name to a bone that exists on the skeleton.
 * @param {string} clipBoneName
 * @param {Map<string, THREE.Bone>} bonesByName
 * @returns {string|null} skeleton bone name
 */
export function resolveClipBoneName(clipBoneName, bonesByName) {
  const raw = String(clipBoneName || '');
  if (!raw || !bonesByName?.size) return null;
  if (bonesByName.has(raw)) return raw;

  const candidates = MIXAMO_CLIP_BONE_CANDIDATES[raw];
  if (candidates) {
    for (const name of candidates) {
      if (bonesByName.has(name)) return name;
    }
  }

  const stripped = raw.replace(/^mixamorig/i, '');
  if (stripped && stripped !== raw) {
    if (bonesByName.has(stripped)) return stripped;
    const again = MIXAMO_CLIP_BONE_CANDIDATES[stripped];
    if (again) {
      for (const name of again) {
        if (bonesByName.has(name)) return name;
      }
    }
  }

  // Case-insensitive fallback for exact skeleton names.
  const lower = raw.toLowerCase();
  for (const name of bonesByName.keys()) {
    if (name.toLowerCase() === lower) return name;
  }
  return null;
}

/**
 * Retarget Mixamo/Meshy library clips onto the preview skeleton:
 * 1. Rename tracks onto Tripo-native / mixamorig bone names when needed.
 * 2. Rescale absolute position keys when cm-style clips hit meter bones.
 *
 * Quaternion keys stay absolute (Mixamo/Meshy). A prior bind-relative rewrite
 * warped Tripo Mixamo runs/dances — leave quats alone.
 *
 * @param {THREE.AnimationClip} clip
 * @param {THREE.Object3D} root
 * @param {{ mismatchRatio?: number }} [opts]
 * @returns {THREE.AnimationClip}
 */
export function adaptClipTracksToSkeleton(clip, root, {
  mismatchRatio = 8,
} = {}) {
  if (!clip?.tracks?.length || !root) return clip;
  const ratioLimit = Number.isFinite(mismatchRatio) && mismatchRatio > 1
    ? mismatchRatio
    : 8;

  const bonesByName = new Map();
  root.traverse((obj) => {
    if (obj?.isBone && obj.name && !bonesByName.has(obj.name)) {
      bonesByName.set(obj.name, obj);
    }
  });
  if (!bonesByName.size) return clip;

  let changed = false;
  /** @type {Map<string, THREE.KeyframeTrack>} */
  const byTarget = new Map();

  for (const track of clip.tracks) {
    const parsed = parseTrackName(track?.name);
    if (!parsed) {
      byTarget.set(String(track.name), track);
      continue;
    }

    const targetBone = resolveClipBoneName(parsed.bone, bonesByName);
    if (!targetBone) {
      // Drop tracks that cannot bind — keeps Three from no-oping silently
      // while we still remap the body. Facial helpers (head_end) are unused.
      changed = true;
      continue;
    }

    let next = track;
    if (targetBone !== parsed.bone) {
      next = track.clone();
      next.name = `${targetBone}.${parsed.prop}`;
      changed = true;
    }

    const bone = bonesByName.get(targetBone);
    if (parsed.prop === 'position') {
      const adapted = adaptPositionTrack(next, bone, ratioLimit);
      if (adapted !== next) {
        next = adapted;
        changed = true;
      }
    }

    const key = next.name;
    // Prefer remapped body tracks over leftover exact-name duplicates.
    if (!byTarget.has(key) || targetBone !== parsed.bone) {
      byTarget.set(key, next);
    }
  }

  if (!changed) return clip;
  return new THREE.AnimationClip(
    `${clip.name}__skelAdapt`,
    clip.duration,
    [...byTarget.values()],
    clip.blendMode,
  );
}

/**
 * @param {string} trackName
 * @returns {{ bone: string, prop: string }|null}
 */
function parseTrackName(trackName) {
  const name = String(trackName || '');
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return null;
  return {
    bone: name.slice(0, dot),
    prop: name.slice(dot + 1),
  };
}

/**
 * @param {THREE.KeyframeTrack} track
 * @param {THREE.Bone|undefined} bone
 * @param {number} ratioLimit
 * @returns {THREE.KeyframeTrack}
 */
function adaptPositionTrack(track, bone, ratioLimit) {
  if (!bone || !track.values || track.values.length < 3 || track.values.length % 3 !== 0) {
    return track;
  }

  const cx = track.values[0];
  const cy = track.values[1];
  const cz = track.values[2];
  const clipMag = Math.hypot(cx, cy, cz);
  const bx = bone.position.x;
  const by = bone.position.y;
  const bz = bone.position.z;
  const bindMag = Math.hypot(bx, by, bz);

  if (!(clipMag > 1e-8)) return track;

  if (bindMag > 1e-8) {
    const ratio = bindMag / clipMag;
    if (ratio >= 1 / ratioLimit && ratio <= ratioLimit) return track;
    const next = track.clone();
    const out = next.values;
    for (let i = 0; i < out.length; i += 1) out[i] *= ratio;
    return next;
  }

  // Bone sits near the origin; a large absolute clip translation would shoot it away.
  if (clipMag > 0.5) {
    const times = track.times?.length ? Array.from(track.times) : [0];
    const values = new Array(times.length * 3);
    for (let i = 0; i < times.length; i += 1) {
      values[i * 3] = bx;
      values[i * 3 + 1] = by;
      values[i * 3 + 2] = bz;
    }
    return new THREE.VectorKeyframeTrack(track.name, times, values);
  }
  return track;
}
