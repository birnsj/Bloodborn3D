/**
 * Play-mode Enemy pawns: independent physics bodies, shared Controllers, AI approach.
 * Camera, pointer lock and first-person presentation stay on the possessed Player.
 */
import * as THREE from 'three';
import { getWorldTransform } from '../../core/hierarchy.js';
import { toMeters } from '../../core/units.js';
import { createPlayController } from './createPlayController.js';
import { bindPawnPhysics } from './bindPawnPhysics.js';
import { EnemyApproachInput } from './enemyApproachInput.js';
import { attachPlayerMesh } from './attachPlayerMesh.js';
import { attachCharacterPrefabVisuals } from './characterPrefabVisuals.js';
import { createPlayerCharacterAnimator, samplePlayerMotion } from './playerCharacterAnimator.js';
import { keepNpcSkinnedMeshesVisible } from './npcPlaySystem.js';
import { listEnemyInstanceRoots, resolveEnemyPrefab } from './enemyPrefabPlay.js';
import {
  attachEnemyWeapon,
  disposeEnemyWeapon,
  tryEnemyFire,
  updateEnemyWeapon,
} from './enemyWeaponPlay.js';
import {
  createPreviewRagdoll,
  flattenCameraLookToXZ,
} from '../ragdoll/previewRagdoll.js';
import { DEFAULT_ENEMY_CONTROLLER_ASSET_ID } from '../../prefabs/enemyPrefab.js';
import {
  enemyFireIntervalReady,
  enemyReactionReady,
  enemyStopDistanceMeters,
  playerInDetectionRange,
  playerVisibleFrom,
  tickEnemyFireInterval,
  updateEnemyReaction,
} from './enemyCombatAi.js';
import {
  disposeDroppedWeapon,
  dropEnemyWeapon,
  syncDroppedWeapon,
} from './enemyWeaponDrop.js';
import { playerHitVolume } from './enemyWeaponFire.js';

const _look = new THREE.Vector3();

/**
 * `createPlayerCharacterAnimator` returns `{ animator, diagnostics }`; an enemy keeps only the
 * animator. Clips are optional, so a failure leaves the static pose instead of aborting the spawn.
 */
async function startEnemyAnimator(options) {
  try {
    const result = await createPlayerCharacterAnimator(options);
    if (!result) return null;
    for (const message of result.diagnostics) console.warn(`[enemy animation] ${message}`);
    if (result.animator && !options.isCurrent()) {
      result.animator.dispose();
      return null;
    }
    return result.animator;
  } catch (err) {
    console.warn('[enemy animation] could not start', err);
    return null;
  }
}

async function loadDoc(loader, id) {
  if (!id || typeof loader !== 'function') return null;
  try {
    return await loader(id);
  } catch {
    return null;
  }
}

/**
 * @param {{
 *   scene: THREE.Scene,
 *   world: object,
 *   physics: object,
 *   canvas: object,
 *   assetResolver: object|null,
 *   resolveCharacter: Function|null,
 *   resolveCharacterPrefab: Function|null,
 *   resolveController: Function|null,
 *   resolveAnimation: Function|null,
 *   isCurrent?: () => boolean,
 *   aspect?: number,
 *   getPlayerPositionMeters?: () => object|null,
 *   combat?: object|null,
 * }} options
 */
export async function createEnemyPlaySystem({
  scene,
  world,
  physics,
  canvas,
  assetResolver = null,
  resolveCharacter = null,
  resolveCharacterPrefab = null,
  resolveController = null,
  resolveAnimation = null,
  isCurrent = () => true,
  aspect = 1,
  getPlayerPositionMeters = null,
  combat = null,
} = {}) {
  const enemies = new Map();
  let disposed = false;
  const getPrefab = (id) => assetResolver?.getPrefabDefinition?.(id) || null;

  const roots = listEnemyInstanceRoots(world);
  await Promise.all(roots.map(async (actor) => {
    if (disposed || !isCurrent()) return;
    const def = await resolveEnemyPrefab(actor.prefab.prefabId, getPrefab);
    if (!def?.enemy || disposed || !isCurrent()) return;

    const enemy = def.enemy;
    let controllerDoc = await loadDoc(resolveController, enemy.controllerAssetId);
    if (!controllerDoc) {
      controllerDoc = await loadDoc(resolveController, DEFAULT_ENEMY_CONTROLLER_ASSET_ID);
    }
    const characterId = enemy.characterId || actor.getComponent?.('NpcCharacter')?.characterId || '';
    const characterDoc = await loadDoc(resolveCharacter, characterId);

    const input = new EnemyApproachInput();
    input.speedMultiplier = Number(enemy.movementSpeedMultiplier);
    if (!Number.isFinite(input.speedMultiplier)) input.speedMultiplier = 1;
    const pawnId = String(actor.id);
    const pawnPhysics = bindPawnPhysics(physics, pawnId);
    const built = createPlayController({
      scene,
      physics: pawnPhysics,
      canvas,
      world,
      characterDoc,
      controllerDoc,
      controllerOwnsPlay: true,
      aspect,
      input,
      showBody: true,
    });
    built.pawn.setBodyCollisionWireframes?.(null, false);

    const worldXform = getWorldTransform(actor, world);
    const pos = worldXform.position || { x: 0, y: 0, z: 0 };
    physics.spawnPawn({
      id: pawnId,
      position: pos,
      eyeHeight: built.playerCollision?.height ?? 160,
      radius: built.playerCollision?.radius ?? 30,
      shapes: built.playerCollision?.shapes || null,
    });

    const yawDegrees = Number(worldXform.rotation?.y) || 0;
    built.player.start({ yawDegrees });

    const entry = {
      actorId: pawnId,
      instanceId: String(actor.prefab.instanceId),
      pawnId,
      pawn: built.pawn,
      controller: built.player,
      physics: pawnPhysics,
      input,
      characterDoc,
      meshAssetId: built.characterMeshAssetId,
      capsuleHeight: built.playerCollision?.height ?? 160,
      collisionShapes: built.playerCollision?.shapes || null,
      collisionRadius: built.playerCollision?.radius ?? 30,
      anim: null,
      prefabVisuals: null,
      prefabSockets: [],
      startingWeaponPrefabId: String(enemy.startingWeaponPrefabId || '').trim(),
      weaponAttach: enemy.weaponAttach || null,
      dropWeaponOnDeath: enemy.dropWeaponOnDeath !== false,
      accuracy: enemy.accuracy,
      movementSpeedMultiplier: enemy.movementSpeedMultiplier,
      reactionTime: enemy.reactionTime,
      fireInterval: enemy.fireInterval,
      detectionRange: enemy.detectionRange,
      stopDistance: enemy.stopDistance,
      reactionElapsed: 0,
      fireIntervalRemaining: 0,
      droppedWeapon: null,
      weaponVisuals: null,
      weaponAnim: null,
      weaponPlay: null,
      weaponFlash: null,
      weaponDefinition: null,
      weapon: null,
      ragdoll: null,
      ragdolled: false,
      ragdolling: false,
      spawnPos: { ...pos },
      spawnYaw: yawDegrees,
    };
    enemies.set(pawnId, entry);

    if (built.characterMeshAssetId) {
      const attached = await attachPlayerMesh(
        built.pawn,
        built.characterMeshAssetId,
        assetResolver,
        {
          capsuleHeight: entry.capsuleHeight,
          isCurrent: () => !disposed && isCurrent(),
        },
      );
      const mesh = built.pawn.getCharacterMesh?.();
      if (attached && mesh) {
        keepNpcSkinnedMeshesVisible(mesh);
        entry.anim = await startEnemyAnimator({
          mesh,
          characterDoc,
          resolveAnimation,
          isCurrent: () => !disposed && isCurrent(),
        });
      }
    }
    if (characterDoc?.prefabId && typeof resolveCharacterPrefab === 'function') {
      try {
        const definition = await resolveCharacterPrefab(characterDoc.prefabId);
        if (definition && !disposed && isCurrent()) {
          entry.prefabSockets = definition.sockets || [];
          entry.prefabVisuals = await attachCharacterPrefabVisuals({
            parent: built.pawn.getSlot?.('attachments') || built.pawn.root,
            definition,
            assetResolver,
            characterMesh: built.pawn.getCharacterMesh?.() || null,
            isCurrent: () => !disposed && isCurrent(),
          });
        }
      } catch {
        /* Prefab attach failures must not abort Play */
      }
    }
    if (entry.startingWeaponPrefabId && !disposed && isCurrent()) {
      try {
        await attachEnemyWeapon(entry, {
          scene,
          assetResolver,
          resolveAnimation,
          isCurrent: () => !disposed && isCurrent(),
        });
      } catch {
        /* Weapon attach failures must not abort Play */
      }
    }
  }));

  if (disposed || !isCurrent()) {
    for (const entry of enemies.values()) disposeEntry(entry, physics, scene);
    enemies.clear();
  }

  function isEnemyDead(entry) {
    if (!entry || entry.ragdolled || entry.ragdolling) return true;
    return combat?.isEnemyDead?.(entry.actorId) === true;
  }

  function disposeEntry(entry, physicsWorld, playScene) {
    try { entry.controller?.stop?.(); } catch { /* ignore */ }
    try { entry.anim?.dispose?.(); } catch { /* ignore */ }
    disposeDroppedWeapon(entry, physicsWorld);
    disposeEnemyWeapon(entry);
    try { entry.prefabVisuals?.dispose?.(); } catch { /* ignore */ }
    try { entry.ragdoll?.dispose?.(); } catch { /* ignore */ }
    try { entry.pawn?.dispose?.(); } catch { /* ignore */ }
    physicsWorld?.removePawn?.(entry.pawnId);
    if (entry.ragdoll?.helpers?.parent) {
      playScene?.remove?.(entry.ragdoll.helpers);
    }
  }

  return {
    list() {
      return [...enemies.values()].map((enemy) => ({
        actorId: enemy.actorId,
        root: enemy.pawn?.root || null,
        hitRoot: enemy.pawn?.getCharacterMesh?.() || null,
        ragdolled: enemy.ragdolled,
      }));
    },

    has(actorId) {
      return enemies.has(String(actorId || ''));
    },

    update(dt) {
      if (disposed) return;
      const playerPos = typeof getPlayerPositionMeters === 'function'
        ? getPlayerPositionMeters()
        : physics?.getPlayerPositionMeters?.();
      for (const enemy of enemies.values()) {
        if (isEnemyDead(enemy)) continue;
        const from = enemy.physics.getPlayerPositionMeters?.();
        if (from && playerPos) {
          enemy.input.aimAt({
            from,
            to: playerPos,
            currentYaw: enemy.controller.yaw,
            stopDistance: enemyStopDistanceMeters(enemy.stopDistance),
            detectionRange: toMeters(enemy.detectionRange),
          });
        }
        enemy.controller.update(dt);
      }
    },

    afterStep(dt) {
      if (disposed) return;
      const step = Math.max(0, Number(dt) || 0);
      for (const enemy of enemies.values()) {
        if (enemy.ragdolled) {
          enemy.ragdoll?.step?.(step);
          syncDroppedWeapon(enemy, physics);
          continue;
        }
        if (isEnemyDead(enemy)) continue;
        tickEnemyFireInterval(enemy, step);
        enemy.controller.syncCamera?.(dt);
        if (enemy.anim) enemy.anim.update(dt, samplePlayerMotion(enemy.physics));
        enemy.prefabVisuals?.updateBoneBinds?.(enemy.pawn.getCharacterMesh?.() || null);
        updateEnemyWeapon(enemy, dt);
        const from = enemy.physics.getPlayerPositionMeters?.();
        const playerVolume = typeof combat?.getPlayerHitVolume === 'function'
          ? combat.getPlayerHitVolume()
          : playerHitVolume(physics);
        const playerPos = playerVolume?.center || null;
        const cast = typeof combat?.castPlayRay === 'function'
          ? combat.castPlayRay.bind(combat)
          : (origin, dir, range) => physics?.castPlayRay?.(origin, dir, range) || null;
        const acquired = playerInDetectionRange(from, playerPos, enemy.detectionRange)
          && playerVisibleFrom(from, playerPos, cast);
        updateEnemyReaction(enemy, step, acquired);
        if (acquired && enemyReactionReady(enemy) && enemyFireIntervalReady(enemy)) {
          tryEnemyFire(enemy, { physics, combat, isDead: false });
        }
      }
    },

    async fire(camera, opts = {}) {
      if (disposed || !camera) return false;
      const actorId = opts.actorId;
      if (!actorId) return false;
      const enemy = enemies.get(String(actorId));
      if (!enemy || enemy.ragdolled || enemy.ragdolling) return false;
      const mesh = enemy.pawn?.getCharacterMesh?.() || enemy.pawn?.root;
      if (!mesh) return false;
      enemy.ragdolling = true;
      try {
        const look = opts.direction || camera.getWorldDirection(_look);
        const flat = flattenCameraLookToXZ({ x: look.x, z: look.z });
        const force = THREE.MathUtils.clamp(
          Number.isFinite(opts.force) ? Number(opts.force) : 0.68,
          0,
          1.5,
        );
        try { enemy.controller?.stop?.(); } catch { /* ignore */ }
        try { enemy.anim?.suspend?.(); } catch { /* ignore */ }
        const pos = enemy.physics.getPlayerPositionMeters?.();
        const floorY = pos
          ? pos.y - toMeters(enemy.capsuleHeight) * 0.5
          : toMeters(enemy.spawnPos.y);
        let ragdoll = null;
        try {
          ragdoll = await createPreviewRagdoll(mesh, {
            floorY,
            environmentColliders: physics?.exportStaticColliderSnapshots?.() || [],
            settings: {
              ...(enemy.characterDoc?.ragdoll || {}),
              enabled: true,
              impulseStrength: force,
              impulseAim: 'forward',
              impulseTarget: 'hips',
              impulseUpBias: 0.12,
              shoveDirX: flat.x,
              shoveDirZ: flat.z,
            },
          });
        } catch {
          ragdoll = null;
        }
        if (disposed || !isCurrent() || !ragdoll) {
          ragdoll?.dispose?.();
          return false;
        }
        if (enemy.dropWeaponOnDeath) {
          dropEnemyWeapon(enemy, { scene, physics });
        }
        enemy.ragdoll = ragdoll;
        enemy.ragdolled = true;
        try { enemy.controller?.stop?.(); } catch { /* ignore */ }
        physics?.removePawn?.(enemy.pawnId);
        // The ragdoll poses the pawn mesh. Hiding the root would hide the corpse.
        if (enemy.pawn?.root) enemy.pawn.root.visible = true;
        keepNpcSkinnedMeshesVisible(mesh);
        if (ragdoll.helpers && scene && !ragdoll.helpers.parent) {
          scene.add(ragdoll.helpers);
          ragdoll.setHelpersVisible?.(false);
        }
        ragdoll.applyHit?.({
          impulseStrength: force,
          impulseAim: 'forward',
          impulseTarget: 'hips',
          impulseUpBias: 0.12,
          shoveDirX: flat.x,
          shoveDirZ: flat.z,
        });
        return true;
      } finally {
        enemy.ragdolling = false;
      }
    },

    async resetAll() {
      if (disposed) return 0;
      let n = 0;
      for (const enemy of enemies.values()) {
        if (disposed || !isCurrent()) break;
        try { enemy.ragdoll?.dispose?.(); } catch { /* ignore */ }
        disposeDroppedWeapon(enemy, physics);
        disposeEnemyWeapon(enemy);
        enemy.ragdoll = null;
        enemy.ragdolled = false;
        enemy.ragdolling = false;
        enemy.reactionElapsed = 0;
        enemy.fireIntervalRemaining = 0;
        if (enemy.pawn?.root) enemy.pawn.root.visible = true;
        physics.spawnPawn({
          id: enemy.pawnId,
          position: enemy.spawnPos,
          eyeHeight: enemy.capsuleHeight,
          radius: enemy.collisionRadius ?? 30,
          shapes: enemy.collisionShapes,
        });
        if (enemy.meshAssetId && enemy.pawn) {
          try { enemy.anim?.dispose?.(); } catch { /* ignore */ }
          enemy.anim = null;
          const attached = await attachPlayerMesh(
            enemy.pawn,
            enemy.meshAssetId,
            assetResolver,
            {
              capsuleHeight: enemy.capsuleHeight,
              isCurrent: () => !disposed && isCurrent(),
            },
          );
          const mesh = enemy.pawn.getCharacterMesh?.();
          if (attached && mesh) {
            keepNpcSkinnedMeshesVisible(mesh);
            enemy.anim = await startEnemyAnimator({
              mesh,
              characterDoc: enemy.characterDoc,
              resolveAnimation,
              isCurrent: () => !disposed && isCurrent(),
            });
            enemy.prefabVisuals?.bindToCharacterMesh?.(mesh);
          }
        }
        if (enemy.startingWeaponPrefabId) {
          try {
            await attachEnemyWeapon(enemy, {
              scene,
              assetResolver,
              resolveAnimation,
              isCurrent: () => !disposed && isCurrent(),
            });
          } catch {
            /* Weapon remount failures must not abort reset */
          }
        }
        enemy.input.speedMultiplier = Number(enemy.movementSpeedMultiplier);
        if (!Number.isFinite(enemy.input.speedMultiplier)) enemy.input.speedMultiplier = 1;
        enemy.controller.start({ yawDegrees: enemy.spawnYaw });
        n += 1;
      }
      return n;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of enemies.values()) disposeEntry(entry, physics, scene);
      enemies.clear();
    },
  };
}
