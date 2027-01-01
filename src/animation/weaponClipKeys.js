/**
 * Engine-neutral weapon clip keyframes.
 * Track paths use Play node names (`equipped-weapon-anim` and prefab actor ids).
 * Positions are meters. Rotations are quaternions.
 */

import { degToRad } from '../core/math3d.js';
import { toMeters } from '../core/units.js';
import { strideForValueType } from './editAnimationClip.js';

export const WEAPON_CLIP_ANIM_ROOT = 'equipped-weapon-anim';
export const WEAPON_CLIP_KEY_EPS = 1e-3;
export const WEAPON_CLIP_NEW_DURATION = 1;

export function cloneAnimTracks(tracks) {
  return (Array.isArray(tracks) ? tracks : []).map((track) => ({
    path: track.path,
    valueType: track.valueType,
    times: Array.isArray(track.times) ? track.times.slice() : [],
    values: Array.isArray(track.values) ? track.values.slice() : [],
  }));
}

export function cloneAnimationClipDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  return {
    ...doc,
    tracks: cloneAnimTracks(doc.tracks),
    source: doc.source && typeof doc.source === 'object' ? { ...doc.source } : doc.source,
  };
}

export function quaternionFromEulerDegrees(rotation = {}) {
  const hx = degToRad(Number(rotation.x) || 0) * 0.5;
  const hy = degToRad(Number(rotation.y) || 0) * 0.5;
  const hz = degToRad(Number(rotation.z) || 0) * 0.5;
  const cx = Math.cos(hx);
  const sx = Math.sin(hx);
  const cy = Math.cos(hy);
  const sy = Math.sin(hy);
  const cz = Math.cos(hz);
  const sz = Math.sin(hz);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function restTrack(path, valueType, values) {
  return {
    path,
    valueType,
    times: [0],
    values: values.slice(),
  };
}

/**
 * Rest-pose tracks for a resolved Weapon prefab, matching Play node locals.
 * @param {object} definition
 * @returns {object[]}
 */
export function createWeaponRestClipTracks(definition) {
  const tracks = [
    restTrack(`${WEAPON_CLIP_ANIM_ROOT}.position`, 'vector3', [0, 0, 0]),
    restTrack(`${WEAPON_CLIP_ANIM_ROOT}.quaternion`, 'quaternion', [0, 0, 0, 1]),
    restTrack(`${WEAPON_CLIP_ANIM_ROOT}.scale`, 'vector3', [1, 1, 1]),
  ];
  for (const actor of definition?.actors || []) {
    const id = String(actor?.id || '').trim();
    if (!id) continue;
    const t = actor.transform || {};
    const p = t.position || {};
    const r = t.rotation || {};
    const s = t.scale || {};
    tracks.push(
      restTrack(`${id}.position`, 'vector3', [
        toMeters(Number(p.x) || 0),
        toMeters(Number(p.y) || 0),
        toMeters(Number(p.z) || 0),
      ]),
      restTrack(`${id}.quaternion`, 'quaternion', quaternionFromEulerDegrees(r)),
      restTrack(`${id}.scale`, 'vector3', [
        Number.isFinite(Number(s.x)) ? Number(s.x) : 1,
        Number.isFinite(Number(s.y)) ? Number(s.y) : 1,
        Number.isFinite(Number(s.z)) ? Number(s.z) : 1,
      ]),
    );
  }
  return tracks;
}

function findKeyIndex(times, time) {
  const t = Number(time);
  if (!Number.isFinite(t)) return -1;
  return times.findIndex((existing) => Math.abs(existing - t) <= WEAPON_CLIP_KEY_EPS);
}

/**
 * Insert or replace one key on a track. Creates the track when missing.
 * @returns {{ tracks: object[], duration: number }}
 */
export function upsertClipKeyframe(tracks, duration, {
  path,
  valueType,
  time,
  values,
} = {}) {
  const nodePath = String(path || '').trim();
  const stride = strideForValueType(valueType);
  const nextValues = Array.isArray(values) ? values.map((v) => Number(v) || 0) : [];
  if (!nodePath || nextValues.length < stride) {
    return { tracks: cloneAnimTracks(tracks), duration: Math.max(0, Number(duration) || 0) };
  }
  const t = Math.max(0, Number(time) || 0);
  const next = cloneAnimTracks(tracks);
  let track = next.find((item) => item.path === nodePath && item.valueType === valueType);
  if (!track) {
    track = { path: nodePath, valueType, times: [], values: [] };
    next.push(track);
  }
  const existing = findKeyIndex(track.times, t);
  if (existing >= 0) {
    for (let i = 0; i < stride; i += 1) {
      track.values[existing * stride + i] = nextValues[i];
    }
  } else {
    let insertAt = track.times.findIndex((item) => item > t);
    if (insertAt < 0) insertAt = track.times.length;
    track.times.splice(insertAt, 0, t);
    track.values.splice(insertAt * stride, 0, ...nextValues.slice(0, stride));
  }
  return {
    tracks: next,
    duration: Math.max(Number(duration) || 0, t),
  };
}

/**
 * Record position, rotation, and scale for one Play node at `time`.
 * Replaces keys that already sit on that playhead.
 */
export function recordNodePoseKeys(tracks, duration, nodeName, time, pose) {
  const name = String(nodeName || '').trim();
  if (!name || !pose) {
    return { tracks: cloneAnimTracks(tracks), duration: Math.max(0, Number(duration) || 0) };
  }
  let next = { tracks: cloneAnimTracks(tracks), duration: Math.max(0, Number(duration) || 0) };
  next = upsertClipKeyframe(next.tracks, next.duration, {
    path: `${name}.position`,
    valueType: 'vector3',
    time,
    values: [pose.px, pose.py, pose.pz],
  });
  next = upsertClipKeyframe(next.tracks, next.duration, {
    path: `${name}.quaternion`,
    valueType: 'quaternion',
    time,
    values: [pose.qx, pose.qy, pose.qz, pose.qw],
  });
  next = upsertClipKeyframe(next.tracks, next.duration, {
    path: `${name}.scale`,
    valueType: 'vector3',
    time,
    values: [pose.sx, pose.sy, pose.sz],
  });
  return next;
}

/**
 * Delete keys at `time` on every track for `nodeName`.
 * Empty tracks are dropped. The clip keeps at least one remaining track.
 */
export function deleteNodeKeysAtTime(tracks, duration, nodeName, time) {
  const name = String(nodeName || '').trim();
  const next = [];
  for (const track of cloneAnimTracks(tracks)) {
    if (!name || !String(track.path || '').startsWith(`${name}.`)) {
      next.push(track);
      continue;
    }
    const stride = strideForValueType(track.valueType);
    const keepTimes = [];
    const keepValues = [];
    for (let i = 0; i < track.times.length; i += 1) {
      if (Math.abs(track.times[i] - time) <= WEAPON_CLIP_KEY_EPS) continue;
      keepTimes.push(track.times[i]);
      const start = i * stride;
      for (let c = 0; c < stride; c += 1) keepValues.push(track.values[start + c]);
    }
    if (!keepTimes.length) continue;
    next.push({
      ...track,
      times: keepTimes,
      values: keepValues,
    });
  }
  if (!next.length) return null;
  return {
    tracks: next,
    duration: Math.max(0, Number(duration) || 0),
  };
}

export function nodeHasKeyAtTime(tracks, nodeName, time) {
  const name = String(nodeName || '').trim();
  if (!name) return false;
  return (Array.isArray(tracks) ? tracks : []).some((track) => (
    String(track.path || '').startsWith(`${name}.`)
    && findKeyIndex(track.times || [], time) >= 0
  ));
}

export function keyframeTimesForNode(tracks, nodeName) {
  const name = String(nodeName || '').trim();
  const times = new Set();
  if (!name) return [];
  for (const track of Array.isArray(tracks) ? tracks : []) {
    if (!String(track.path || '').startsWith(`${name}.`)) continue;
    for (const time of track.times || []) {
      if (Number.isFinite(time)) times.add(Number(time.toFixed(4)));
    }
  }
  return [...times].sort((a, b) => a - b);
}

export function setClipDuration(doc, duration) {
  const next = cloneAnimationClipDoc(doc);
  if (!next) return null;
  next.duration = Math.max(0, Number(duration) || 0);
  return next;
}

/** Duplicate / Save As keep whatever ids the source clip already had. */
export function clipCopyAssetIds(source) {
  return {
    characterId: source?.characterId ? String(source.characterId) : null,
    meshAssetId: source?.meshAssetId ? String(source.meshAssetId) : null,
  };
}
