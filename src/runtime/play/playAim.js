/**
 * Where a Play shot starts and which way it goes, per controller.
 *
 * First person fires along the camera. Third person and isometric only use the camera
 * (crosshair or cursor) to choose a point, then fire from the shooter toward it, so
 * weapon range and obstruction are measured from the shooter, not from the camera.
 */
import * as THREE from 'three';
import { PLAYER_PAWN_ID } from '../physics/playerPhysics.js';
import { pickNpcAlongRay } from './npcPlaySystem.js';
import { cameraShotRay, resolvePlayShot } from './playShot.js';

/** Chest: height above the capsule centre, as a fraction of the capsule height. */
export const SHOT_HEIGHT_FRACTION = 0.2;
/** How far to look for what is under the crosshair. Weapon range is applied by the shot. */
const AIM_FAR_M = 200;
/** A wall closer than this past the shooter must not swing the shot sideways. */
const MIN_AIM_AHEAD_M = 1;
/** A cursor this close to the shooter gives no usable direction. */
const MIN_CURSOR_REACH_M = 0.2;

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();

const plain = (v) => ({ x: v.x, y: v.y, z: v.z });
const vector = (p) => new THREE.Vector3(p.x, p.y, p.z);

export function shooterChest(physics) {
  const centre = physics?.getPlayerPositionMeters?.();
  if (!centre) return null;
  const height = Number(physics.getPawn?.(PLAYER_PAWN_ID)?.capsule?.height) || 0;
  return { x: centre.x, y: centre.y + height * SHOT_HEIGHT_FRACTION, z: centre.z };
}

/** Body yaw (radians) that faces along a direction; 0 faces -Z, as Play movement does. */
export function yawFacing(dir) {
  return Math.atan2(-dir.x, -dir.z);
}

function yawForward(yaw) {
  return { x: -Math.sin(yaw || 0), y: 0, z: -Math.cos(yaw || 0) };
}

function rayToward(origin, point, fallbackDir) {
  const dir = vector(point).sub(vector(origin));
  if (dir.lengthSq() < 1e-6) return { origin, dir: fallbackDir };
  return { origin, dir: plain(dir.normalize()) };
}

/** Third person: fire from the shooter at whatever is under the centre crosshair. */
export function crosshairShotRay({ camera, shooter, targets, physics }) {
  const view = cameraShotRay(camera);
  const dir = vector(view.dir).normalize();
  const start = vector(view.origin);
  // Start at the shooter's depth so nothing between the camera and the player is aimed at.
  start.addScaledVector(dir, Math.max(0, vector(shooter).sub(start).dot(dir)));
  const npcPick = pickNpcAlongRay(targets, start, dir, AIM_FAR_M);
  const worldHit = physics?.castPlayRay?.(plain(start), plain(dir), AIM_FAR_M) || null;
  const seen = resolvePlayShot({ npcPick, worldHit });
  const aim = seen.kind === 'npc'
    ? npcPick.point
    : start.addScaledVector(dir, Math.max(MIN_AIM_AHEAD_M, worldHit?.distance ?? AIM_FAR_M));
  return rayToward(shooter, aim, plain(dir));
}

/**
 * Point the cursor aims at: the NPC under it, otherwise the spot at chest height so the
 * shot stays level. Null when there is no cursor yet or it gives no direction.
 */
export function cursorAimPoint({ camera, cursor, shooter, targets }) {
  if (!camera || !cursor || !shooter) return null;
  camera.updateMatrixWorld?.(true);
  _raycaster.setFromCamera(_ndc.set(cursor.x, cursor.y), camera);
  const { origin, direction } = _raycaster.ray;
  const npcPick = pickNpcAlongRay(targets, origin, direction);
  if (npcPick) return npcPick.point;
  const t = (shooter.y - origin.y) / direction.y;
  if (!(t > 0) || !Number.isFinite(t)) return null;
  const x = origin.x + direction.x * t;
  const z = origin.z + direction.z * t;
  if (Math.hypot(x - shooter.x, z - shooter.z) < MIN_CURSOR_REACH_M) return null;
  return { x, y: shooter.y, z };
}

/** Shot for the current controller. Controllers without `aimMode` fire along the camera. */
export function playShotRay({ player, camera, physics, targets }) {
  const shooter = player?.aimMode ? shooterChest(physics) : null;
  if (!shooter) return cameraShotRay(camera);
  if (player.aimMode === 'cursor') {
    const forward = yawForward(player.facingYaw ?? player.yaw);
    const aim = cursorAimPoint({ camera, cursor: player.input?.getCursorNdc?.(), shooter, targets });
    return aim ? rayToward(shooter, aim, forward) : { origin: shooter, dir: forward };
  }
  return crosshairShotRay({ camera, shooter, targets, physics });
}

/** Cursor-aimed characters face the cursor, independently of the camera yaw. */
export function updatePlayFacing({ player, physics, targets }) {
  if (player?.aimMode !== 'cursor') return;
  const shooter = shooterChest(physics);
  const aim = cursorAimPoint({
    camera: player.camera,
    cursor: player.input?.getCursorNdc?.(),
    shooter,
    targets,
  });
  if (aim) player.facingYaw = yawFacing({ x: aim.x - shooter.x, z: aim.z - shooter.z });
}

/** One-line control prompt for the standalone player and the Play window. */
export function playControlsPrompt(player) {
  if (player?.aimMode !== 'cursor') {
    return 'Click to capture the mouse. WASD to move, Space to jump, Esc to release.';
  }
  const rotate = player.iso?.yawOrbit !== false ? ' Right-drag to rotate the camera.' : '';
  return `Click to shoot toward the cursor.${rotate} WASD to move, Space to jump.`;
}
