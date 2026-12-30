/**
 * Prefab Editor first-person weapon preview helpers.
 * Camera numbers come from the same Play controller path; this module does not draw.
 */
import { snapMovedAxis } from '../../core/gridSnap.js';
import { normalizeWorldPlay } from '../../core/worldPlay.js';
import {
  normalizePlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import { normalizePlayerBlock } from '../../prefabs/playerPrefab.js';
import { resolvePlaySettings } from '../../runtime/play/createPlayController.js';

export const PREFAB_PREVIEW_MODES = Object.freeze(['prefab', 'firstPerson']);
export const PREFAB_PREVIEW_ASPECTS = Object.freeze(['fit', '16:9', '16:10']);

export const PREFAB_PREVIEW_ASPECT_LABELS = Object.freeze({
  fit: 'Fit',
  '16:9': '16:9',
  '16:10': '16:10',
});

/** Play PlayerPawn perspective near/far (meters). */
export const PLAY_CAMERA_NEAR = 0.05;
export const PLAY_CAMERA_FAR = 5000;

export function previewAspectRatio(aspectId) {
  if (aspectId === '16:9') return 16 / 9;
  if (aspectId === '16:10') return 16 / 10;
  return null;
}

/**
 * Fit a letterboxed frame inside the host. Fit uses the whole host.
 * @returns {{ width: number, height: number, left: number, top: number }}
 */
export function letterboxSize(hostWidth, hostHeight, aspectId) {
  const width = Math.max(1, Number(hostWidth) || 1);
  const height = Math.max(1, Number(hostHeight) || 1);
  const aspect = previewAspectRatio(aspectId);
  if (!aspect) {
    return { width, height, left: 0, top: 0 };
  }
  const hostAspect = width / height;
  if (hostAspect > aspect) {
    const frameH = height;
    const frameW = frameH * aspect;
    return { width: frameW, height: frameH, left: (width - frameW) / 2, top: 0 };
  }
  const frameW = width;
  const frameH = frameW / aspect;
  return { width: frameW, height: frameH, left: 0, top: (height - frameH) / 2 };
}

export function cloneWeaponAttach(attach) {
  const player = normalizePlayerBlock({ weaponAttach: attach }) || normalizePlayerBlock({});
  return {
    position: { ...player.weaponAttach.position },
    rotation: { ...player.weaponAttach.rotation },
    scale: { ...player.weaponAttach.scale },
  };
}

export function weaponAttachEquals(a, b) {
  const left = cloneWeaponAttach(a);
  const right = cloneWeaponAttach(b);
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * First Person preview is available when the prefab has a Player block and the
 * assigned Controller (already resolved, including inheritance) is first person.
 */
export function playerPrefabSupportsFirstPersonPreview(player, controllerDoc) {
  if (!player) return false;
  if (!player.controllerAssetId) return false;
  if (!controllerDoc) return false;
  const kind = controllerDoc.controllerId || controllerDoc.play?.controller;
  return kind === 'firstPerson';
}

/**
 * Match createPlayController when a Player prefab owns play: Controller FOV,
 * eye height, pawn hierarchy, and capsule height.
 */
export function resolveFirstPersonPreviewSetup(controllerDoc) {
  if (!controllerDoc) return null;
  const settings = resolvePlaySettings({}, null, null, {
    preferController: true,
    controllerDoc,
  });
  if (settings.controller !== 'firstPerson') return null;
  const hierarchy = normalizePlayerPawnHierarchy(controllerDoc.pawn);
  const primary = primaryCollisionCapsule(hierarchy);
  const play = normalizeWorldPlay(controllerDoc.play);
  return {
    fov: settings.firstPerson.fov,
    eyeHeight: settings.firstPerson.eyeHeight,
    capsuleHeight: primary.height,
    hierarchy,
    near: PLAY_CAMERA_NEAR,
    far: PLAY_CAMERA_FAR,
    playFov: play.firstPerson.fov,
  };
}

/**
 * Apply one owned-map gizmo sample to Player.weaponAttach.
 * Start attach is camera-local; the first-person preview camera looks with yaw 0
 * and pitch 0, so world axes match camera-local axes.
 */
export function applyWeaponAttachGizmoSample(startAttach, drag, sample, {
  gizmoSpace = 'world',
  gridSnap = true,
  gridSize = 25,
  rotationSnapDegrees = 5,
  scaleSnapIncrement = 0.1,
  altKey = false,
} = {}) {
  if (!drag || !sample) return cloneWeaponAttach(startAttach);
  const start = cloneWeaponAttach(startAttach);
  const next = cloneWeaponAttach(startAttach);

  if (drag.type === 'move') {
    if (sample.deltaEditor == null) return next;
    const delta = sample.deltaEditor;
    const dir = sample.dir
      ? { x: sample.dir[0], y: sample.dir[1], z: sample.dir[2] }
      : null;
    const freeMove = !gridSnap && !altKey;
    const snapStep = altKey ? 1 : gridSize;
    if (dir && gizmoSpace === 'local') {
      let scalar = delta;
      if (!freeMove) scalar = Math.round(scalar / snapStep) * snapStep;
      next.position.x = start.position.x + dir.x * scalar;
      next.position.y = start.position.y + dir.y * scalar;
      next.position.z = start.position.z + dir.z * scalar;
    } else {
      const axis = drag.axis;
      if (freeMove) {
        next.position[axis] = start.position[axis] + delta;
      } else {
        next.position[axis] = snapMovedAxis({
          startValue: start.position[axis],
          delta,
          gridSize: snapStep,
          sizeAlongAxis: null,
        });
      }
    }
    return next;
  }

  if (drag.type === 'rotate') {
    if (sample.deltaDegrees == null) return next;
    const raw = sample.deltaDegrees;
    const rotStep = rotationSnapDegrees ?? 5;
    const useRotSnap = gridSnap && !altKey;
    const snapDeg = useRotSnap ? Math.round(raw / rotStep) * rotStep : raw;
    next.rotation[drag.axis] = start.rotation[drag.axis] + snapDeg;
    return next;
  }

  if (drag.type === 'scale') {
    if (sample.deltaEditor == null) return next;
    const factor = sample.deltaEditor / 100;
    const scaleStep = scaleSnapIncrement ?? 0.1;
    const useScaleSnap = gridSnap && !altKey && scaleStep > 0;
    const uniform = drag.axis === 'xyz';
    const axes = uniform ? ['x', 'y', 'z'] : [drag.axis];
    for (const axis of axes) {
      let value = start.scale[axis] + factor;
      if (useScaleSnap) value = Math.round(value / scaleStep) * scaleStep;
      next.scale[axis] = Math.max(0.01, value);
    }
    return next;
  }

  return next;
}
