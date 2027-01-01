/**
 * Per-Enemy world-space weapon: attach, clips, muzzle flash, fire-rate cooldown.
 * Reuses the same hold / Grip / Muzzle graph as the first-person Player weapon.
 */
import * as THREE from 'three';
import { findMuzzleSocket, findSocketByBone } from '../../prefabs/prefabSockets.js';
import { loadResolvedPlayWeaponPrefab } from './playWeapon.js';
import { attachWorldWeaponVisuals } from './equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from './equippedWeaponAnimator.js';
import { createEquippedWeaponPlay } from './equippedWeaponPlay.js';
import { createEquippedWeaponMuzzleFlash } from './equippedWeaponMuzzleFlash.js';
import { samplePlayerMotion } from './playerCharacterAnimator.js';
import {
  isFacingTarget,
  playerHitVolume,
  resolveEnemyShot,
  weaponRangeMeters,
} from './enemyWeaponFire.js';
import { deviateAimDirection } from './enemyAccuracy.js';
import { noteEnemyFireInterval } from './enemyCombatAi.js';

const _muzzle = new THREE.Vector3();
const WEAPON_HAND_BONE = 'RightHand';
/** Shared Weapon fireRate. Enemy Fire Interval is applied separately by AI. */
export function enemyAiFireRate(fireRate) {
  const rate = Number(fireRate);
  if (Number.isFinite(rate) && rate > 0) return rate;
  return 0;
}

export function findHandSocketNode(prefabRoot, sockets) {
  if (!prefabRoot) return null;
  const socket = findSocketByBone(sockets, WEAPON_HAND_BONE);
  if (socket) {
    const named = prefabRoot.getObjectByName(socket.id);
    if (named) return named;
  }
  let found = null;
  prefabRoot.traverse((obj) => {
    if (found || !obj?.userData?.bbCharacterPrefabSocket) return;
    if (obj.userData.bbSocketBone === WEAPON_HAND_BONE) found = obj;
  });
  return found;
}

function muzzleOrigin(entry, fallback) {
  const socket = findMuzzleSocket(entry.weaponDefinition?.sockets);
  const node = socket && entry.weaponVisuals?.animRoot?.getObjectByName(socket.id);
  if (node) {
    node.getWorldPosition(_muzzle);
    return { x: _muzzle.x, y: _muzzle.y, z: _muzzle.z };
  }
  return fallback;
}

export function disposeEnemyWeapon(entry) {
  try { entry.weaponFlash?.dispose?.(); } catch { /* ignore */ }
  try { entry.weaponAnim?.dispose?.(); } catch { /* ignore */ }
  try { entry.weaponVisuals?.dispose?.(); } catch { /* ignore */ }
  entry.weaponFlash = null;
  entry.weaponAnim = null;
  entry.weaponVisuals = null;
  entry.weaponPlay = null;
  entry.weaponDefinition = null;
  entry.weapon = null;
}

export async function attachEnemyWeapon(entry, {
  scene,
  assetResolver,
  resolveAnimation,
  isCurrent = () => true,
} = {}) {
  disposeEnemyWeapon(entry);
  const weaponId = String(entry.startingWeaponPrefabId || '').trim();
  if (!weaponId) return false;
  const definition = await loadResolvedPlayWeaponPrefab(assetResolver, weaponId);
  if (!definition?.weapon || !isCurrent()) return false;
  const sockets = entry.prefabSockets || [];
  const hand = findHandSocketNode(entry.prefabVisuals?.root, sockets);
  if (!hand) return false;
  const visuals = await attachWorldWeaponVisuals({
    parent: hand,
    definition,
    weaponAttach: entry.weaponAttach || null,
    assetResolver,
    isCurrent,
  });
  if (!visuals || !isCurrent()) {
    visuals?.dispose?.();
    return false;
  }
  entry.weaponDefinition = definition;
  entry.weapon = definition.weapon;
  entry.weaponVisuals = visuals;
  entry.weaponPlay = createEquippedWeaponPlay();
  entry.weaponAnim = await createEquippedWeaponAnimator({
    hold: visuals.hold,
    fireAnimationId: definition.weapon.fireAnimationId,
    equipAnimationId: definition.weapon.equipAnimationId,
    reloadAnimationId: definition.weapon.reloadAnimationId,
    holsterAnimationId: definition.weapon.holsterAnimationId,
    idleAnimationId: definition.weapon.idleAnimationId,
    walkAnimationId: definition.weapon.walkAnimationId,
    resolveAnimation,
    isCurrent,
  });
  entry.weaponAnim?.playEquip?.();
  try {
    entry.weaponFlash = await createEquippedWeaponMuzzleFlash({
      lightParent: scene,
      firstPersonLayer: false,
      visuals,
      definition,
      assetResolver,
    });
  } catch {
    entry.weaponFlash = null;
  }
  return isCurrent();
}

export function updateEnemyWeapon(entry, dt) {
  if (!entry?.weaponPlay) return;
  const motion = samplePlayerMotion(entry.physics);
  entry.weaponAnim?.update?.(dt, motion);
  entry.weaponPlay.update({
    anim: entry.weaponAnim,
    hold: entry.weaponVisuals?.hold || null,
    dt,
  });
  entry.weaponFlash?.update?.(dt);
}

export function tryEnemyFire(entry, {
  physics,
  combat,
  isDead = false,
} = {}) {
  if (!entry || isDead || entry.ragdolled || entry.ragdolling) return null;
  if (!entry.weapon || !entry.weaponPlay?.canFire(entry.weaponAnim)) return null;
  const from = entry.physics?.getPlayerPositionMeters?.();
  const playerVolume = typeof combat?.getPlayerHitVolume === 'function'
    ? combat.getPlayerHitVolume()
    : playerHitVolume(physics);
  if (!from || !playerVolume?.center) return null;
  if (!isFacingTarget(entry.controller?.yaw, from, playerVolume.center)) return null;

  const rangeMeters = weaponRangeMeters(entry.weapon.range);
  const origin = muzzleOrigin(entry, from);
  const dx = playerVolume.center.x - origin.x;
  const dy = playerVolume.center.y - origin.y;
  const dz = playerVolume.center.z - origin.z;
  const dist = Math.hypot(dx, dy, dz);
  if (!(dist > 1e-6) || dist > rangeMeters + playerVolume.radius) return null;

  entry.pawn?.root?.updateMatrixWorld?.(true);
  const perfect = { x: dx / dist, y: dy / dist, z: dz / dist };
  const dir = deviateAimDirection(perfect, entry.accuracy, combat?.random) || perfect;
  const worldHit = typeof combat?.castPlayRay === 'function'
    ? combat.castPlayRay(origin, dir, rangeMeters)
    : physics?.castPlayRay?.(origin, dir, rangeMeters) || null;
  const shot = resolveEnemyShot({
    origin,
    target: playerVolume.center,
    rangeMeters,
    playerVolume,
    worldHit,
    direction: dir,
  });

  entry.weaponPlay.noteFired(enemyAiFireRate(entry.weapon.fireRate));
  noteEnemyFireInterval(entry);
  entry.weaponFlash?.fire?.();
  entry.weaponAnim?.playFire?.();
  const fireSoundId = entry.weapon.fireSoundId;
  if (fireSoundId) combat?.playFireSound?.(fireSoundId);

  if (shot.kind === 'world') {
    combat?.onWorldHit?.(shot.worldHit, entry.weapon);
    return { kind: 'world', worldHit: shot.worldHit };
  }
  if (shot.kind !== 'player') return { kind: 'miss' };
  const damage = Number(entry.weapon.damage) || 0;
  if (damage > 0) combat?.damagePlayer?.(damage);
  return { kind: 'player', playerHit: shot.playerHit, damage };
}
