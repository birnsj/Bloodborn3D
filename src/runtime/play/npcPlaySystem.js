/**
 * Play-mode NPCs: spawn Characters mesh, loop a clip, hitscan → preview ragdoll.
 * Own Rapier world per limp (same as Characters preview); shared Play world stays locomotion.
 */
import * as THREE from 'three';
import { getWorldTransform } from '../../core/hierarchy.js';
import { toMeters } from '../../core/units.js';
import { cloneLoadedMesh } from '../meshLoader.js';
import { assetUrl } from '../materialFactory.js';
import { disposeObjectTree } from '../gpuResources.js';
import { animationDocToThreeClip } from '../animation/clipThreeBridge.js';
import { computeCharacterMeshBounds, computeHitscanCharacterBounds } from './characterMeshBounds.js';
import { orientCharacterMeshForPlay } from './attachPlayerMesh.js';
import { attachCharacterPrefabVisuals } from './characterPrefabVisuals.js';
import {
  createPreviewRagdoll,
  flattenCameraLookToXZ,
  RAGDOLL_SHOVE_SPEED_PER_UNIT,
} from '../ragdoll/previewRagdoll.js';

const _box = new THREE.Box3();
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2(0, 0);
const _hitPoint = new THREE.Vector3();
const _look = new THREE.Vector3();

function boxHitNormal(box, point) {
  const dxMin = Math.abs(point.x - box.min.x);
  const dxMax = Math.abs(point.x - box.max.x);
  const dyMin = Math.abs(point.y - box.min.y);
  const dyMax = Math.abs(point.y - box.max.y);
  const dzMin = Math.abs(point.z - box.min.z);
  const dzMax = Math.abs(point.z - box.max.z);
  const nearest = Math.min(dxMin, dxMax, dyMin, dyMax, dzMin, dzMax);
  if (nearest === dxMin) return { x: -1, y: 0, z: 0 };
  if (nearest === dxMax) return { x: 1, y: 0, z: 0 };
  if (nearest === dyMin) return { x: 0, y: -1, z: 0 };
  if (nearest === dyMax) return { x: 0, y: 1, z: 0 };
  if (nearest === dzMin) return { x: 0, y: 0, z: -1 };
  return { x: 0, y: 0, z: 1 };
}

/**
 * Character GLBs keep a bind-pose bounding sphere under a 0.01 armature.
 * After the world scale that sphere is about a centimeter at the spawn feet,
 * while a ragdoll moves the bones meters away. Three.js then hides the corpse
 * as soon as the camera walks off the original spawn point.
 * @param {THREE.Object3D} root
 */
export function keepNpcSkinnedMeshesVisible(root) {
  root?.traverse?.((obj) => {
    if (obj.isSkinnedMesh) obj.frustumCulled = false;
  });
}

/**
 * Seat mesh so feet sit on the group origin (actor feet), human-height scale.
 * @param {THREE.Object3D} root
 * @param {number} [targetHeightM]
 */
export function seatNpcMeshFeetOnOrigin(root, targetHeightM = 1.7) {
  if (!root) return;
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const box = computeCharacterMeshBounds(root);
  if (box.isEmpty()) return;
  const height = box.max.y - box.min.y;
  let scale = 1;
  if (height > 1e-4 && targetHeightM > 0) {
    const ratio = targetHeightM / height;
    if (ratio < 0.75 || ratio > 1.25) scale = ratio;
  }
  root.scale.set(scale, scale, scale);
  root.updateMatrixWorld(true);
  const seated = computeCharacterMeshBounds(root);
  if (seated.isEmpty()) return;
  root.position.set(
    -(seated.min.x + seated.max.x) * 0.5,
    -seated.min.y,
    -(seated.min.z + seated.max.z) * 0.5,
  );
}

/**
 * Character mesh used for hitscan. Prefer `hitRoot` so weapons and FX on the pawn stay out.
 * @param {{ hitRoot?: THREE.Object3D|null, root?: THREE.Object3D|null }} npc
 * @returns {THREE.Object3D|null}
 */
function hitscanRoot(npc) {
  if (!npc) return null;
  if (Object.prototype.hasOwnProperty.call(npc, 'hitRoot')) return npc.hitRoot || null;
  return npc.root || null;
}

/**
 * Pick first NPC whose standing character-mesh AABB intersects a center-screen ray.
 * @param {Array<{ actorId: string, root?: THREE.Object3D, hitRoot?: THREE.Object3D|null, ragdolled: boolean }>} npcs
 * @param {THREE.Camera} camera
 * @returns {{ actorId: string, distance: number, point: { x: number, y: number, z: number }, normal: { x: number, y: number, z: number } }|null}
 */
export function pickNpcAlongCameraRay(npcs, camera, maxDistance) {
  if (!camera || !npcs?.length) return null;
  _ray.setFromCamera(_ndc, camera);
  return pickAlongCurrentRay(npcs, maxDistance);
}

/** Same pick along any world ray, for shots that start at the shooter or the cursor. */
export function pickNpcAlongRay(npcs, origin, dir, maxDistance) {
  if (!origin || !dir || !npcs?.length) return null;
  _ray.ray.origin.set(origin.x, origin.y, origin.z);
  _ray.ray.direction.set(dir.x, dir.y, dir.z).normalize();
  return pickAlongCurrentRay(npcs, maxDistance);
}

function pickAlongCurrentRay(npcs, maxDistance) {
  const cap = Number(maxDistance);
  const hasCap = Number.isFinite(cap) && cap > 0;
  let best = null;
  for (const npc of npcs) {
    if (npc?.ragdolled) continue;
    const target = hitscanRoot(npc);
    if (!target) continue;
    _box.copy(computeHitscanCharacterBounds(target));
    if (_box.isEmpty()) continue;
    const hit = _ray.ray.intersectBox(_box, _hitPoint);
    if (!hit) continue;
    const distance = _ray.ray.origin.distanceTo(_hitPoint);
    if (hasCap && distance > cap) continue;
    if (!best || distance < best.distance) {
      best = {
        actorId: npc.actorId,
        distance,
        point: { x: _hitPoint.x, y: _hitPoint.y, z: _hitPoint.z },
        normal: boxHitNormal(_box, _hitPoint),
      };
    }
  }
  return best;
}

/**
 * @param {THREE.Object3D} mesh
 * @param {THREE.AnimationClip|null} threeClip
 * @param {boolean} loop
 * @returns {THREE.AnimationMixer|null}
 */
function startNpcMixer(mesh, threeClip, loop) {
  if (!mesh || !threeClip) return null;
  const mixer = new THREE.AnimationMixer(mesh);
  const action = mixer.clipAction(threeClip);
  action.setLoop(loop !== false ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
  if (loop === false) action.clampWhenFinished = true;
  action.play();
  return mixer;
}

/**
 * @param {{
 *   scene: THREE.Scene,
 *   world: object,
 *   assetResolver: { getMeshUrl?: (id: string) => string|null }|null,
 *   resolveCharacter: ((id: string) => Promise<object|null>)|null,
 *   resolveAnimation: ((id: string) => Promise<object|null>)|null,
 *   isCurrent?: () => boolean,
 *   physics?: { exportStaticColliderSnapshots?: () => object[] }|null,
 * }} options
 */
export async function createNpcPlaySystem({
  scene,
  world,
  assetResolver = null,
  resolveCharacter = null,
  resolveCharacterPrefab = null,
  resolveAnimation = null,
  isCurrent = () => true,
  physics = null,
  onBodyHit = null,
  skipEnemyPrefabs = true,
} = {}) {
  const { resolveEnemyPrefab } = await import('./enemyPrefabPlay.js');
  /** @type {Map<string, {
   *   actorId: string,
   *   root: THREE.Object3D,
   *   mesh: THREE.Object3D|null,
   *   mixer: THREE.AnimationMixer|null,
   *   ragdoll: object|null,
   *   ragdolled: boolean,
   *   ragdolling: boolean,
   *   characterDoc: object|null,
   *   meshUrl: string,
   *   heightM: number,
   *   threeClip: THREE.AnimationClip|null,
   *   loop: boolean,
   *   spawnPos: { x: number, y: number, z: number },
   *   spawnRot: { x: number, y: number, z: number },
   * }>} */
  const npcs = new Map();
  let disposed = false;
  let resetToken = 0;

  const getPrefab = (id) => assetResolver?.getPrefabDefinition?.(id) || null;
  const actors = [];
  for (const actor of world?.actors || []) {
    const c = actor.getComponent?.('NpcCharacter');
    if (!c || c.enabled === false || !c.characterId) continue;
    if (skipEnemyPrefabs && actor.prefab?.prefabId) {
      const enemyDef = await resolveEnemyPrefab(actor.prefab.prefabId, getPrefab);
      if (enemyDef) continue;
    }
    actors.push(actor);
  }

  /**
   * Tear down limp + replace skinned mesh with a fresh clone (bind pose) and restart clip.
   * @param {typeof npcs extends Map<string, infer V> ? V : never} npc
   */
  async function remountStanding(npc) {
    try { npc.mixer?.stopAllAction?.(); } catch { /* ignore */ }
    npc.mixer = null;
    try { npc.ragdoll?.dispose?.(); } catch { /* ignore */ }
    npc.ragdoll = null;
    npc.ragdolled = false;
    npc.ragdolling = false;

    if (npc.mesh) {
      if (npc.mesh.parent) npc.mesh.parent.remove(npc.mesh);
      try { disposeObjectTree(npc.mesh); } catch { /* ignore */ }
      npc.mesh = null;
    }

    // Authored feet pose (ragdoll only mutates bones; still re-apply in case of drift).
    npc.root.position.set(npc.spawnPos.x, npc.spawnPos.y, npc.spawnPos.z);
    npc.root.rotation.set(npc.spawnRot.x, npc.spawnRot.y, npc.spawnRot.z);

    let loaded = null;
    try {
      loaded = await cloneLoadedMesh(npc.meshUrl);
    } catch {
      return false;
    }
    if (!loaded?.root || disposed || !isCurrent()) {
      if (loaded?.root) disposeObjectTree(loaded.root);
      return false;
    }

    const mesh = loaded.root;
    orientCharacterMeshForPlay(mesh);
    seatNpcMeshFeetOnOrigin(mesh, npc.heightM);
    keepNpcSkinnedMeshesVisible(mesh);
    npc.root.add(mesh);
    npc.mesh = mesh;

    let clip = npc.threeClip;
    if (!clip && loaded.animations?.length) {
      const want = npc.characterDoc?.settings?.defaultClip;
      clip = (want && loaded.animations.find((c) => c.name === want))
        || loaded.animations[0]
        || null;
      npc.threeClip = clip;
    }
    npc.mixer = startNpcMixer(mesh, clip, npc.loop);
    return true;
  }

  await Promise.all(actors.map(async (actor) => {
    if (disposed || !isCurrent()) return;
    const comp = actor.getComponent('NpcCharacter');
    if (!comp?.characterId) return;

    let characterDoc = null;
    try {
      characterDoc = typeof resolveCharacter === 'function'
        ? await resolveCharacter(comp.characterId)
        : null;
    } catch {
      characterDoc = null;
    }
    if (!characterDoc?.meshAssetId || disposed || !isCurrent()) return;

    const path = assetResolver?.getMeshUrl?.(characterDoc.meshAssetId);
    if (!path) return;
    const meshUrl = assetUrl(path) || path;
    let loaded = null;
    try {
      loaded = await cloneLoadedMesh(meshUrl);
    } catch {
      return;
    }
    if (!loaded?.root || disposed || !isCurrent()) {
      if (loaded?.root) disposeObjectTree(loaded.root);
      return;
    }

    const worldXform = getWorldTransform(actor, world);
    const pos = worldXform.position || { x: 0, y: 0, z: 0 };
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const spawnPos = {
      x: toMeters(pos.x),
      y: toMeters(pos.y),
      z: toMeters(pos.z),
    };
    const spawnRot = {
      x: THREE.MathUtils.degToRad(rot.x || 0),
      y: THREE.MathUtils.degToRad(rot.y || 0),
      z: THREE.MathUtils.degToRad(rot.z || 0),
    };

    const root = new THREE.Group();
    root.name = `NpcPlay:${actor.id}`;
    root.userData.npcActorId = actor.id;
    root.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
    root.rotation.set(spawnRot.x, spawnRot.y, spawnRot.z);

    const mesh = loaded.root;
    orientCharacterMeshForPlay(mesh);
    const heightM = Number(characterDoc.heightMeters) > 0
      ? Number(characterDoc.heightMeters)
      : 1.7;
    seatNpcMeshFeetOnOrigin(mesh, heightM);
    keepNpcSkinnedMeshesVisible(mesh);
    root.add(mesh);
    scene?.add?.(root);

    let prefabVisuals = null;
    if (characterDoc.prefabId && typeof resolveCharacterPrefab === 'function') {
      try {
        const definition = await resolveCharacterPrefab(characterDoc.prefabId);
        if (definition && isCurrent() && !disposed) {
          prefabVisuals = await attachCharacterPrefabVisuals({
            parent: root,
            definition,
            assetResolver,
            characterMesh: mesh,
            isCurrent: () => isCurrent() && !disposed,
          });
        }
      } catch {
        prefabVisuals = null;
      }
    }

    const loop = comp.loop !== false;
    const clipId = comp.animationId
      || (typeof characterDoc.settings?.defaultClip === 'string'
        && characterDoc.settings.defaultClip.startsWith('anim_')
        ? characterDoc.settings.defaultClip
        : null);

    let threeClip = null;
    if (clipId && typeof resolveAnimation === 'function') {
      try {
        const animDoc = await resolveAnimation(clipId);
        if (animDoc && isCurrent() && !disposed) {
          threeClip = animationDocToThreeClip(animDoc);
        }
      } catch {
        threeClip = null;
      }
    }
    if (!threeClip && loaded.animations?.length) {
      const want = characterDoc.settings?.defaultClip;
      threeClip = (want && loaded.animations.find((c) => c.name === want))
        || loaded.animations[0]
        || null;
    }

    const mixer = (threeClip && isCurrent() && !disposed)
      ? startNpcMixer(mesh, threeClip, loop)
      : null;

    npcs.set(actor.id, {
      actorId: actor.id,
      root,
      mesh,
      mixer,
      ragdoll: null,
      ragdolled: false,
      ragdolling: false,
      characterDoc,
      prefabVisuals,
      meshUrl,
      heightM,
      threeClip,
      loop,
      spawnPos,
      spawnRot,
    });
  }));

  if (disposed || !isCurrent()) {
    for (const entry of npcs.values()) {
      entry.mixer?.stopAllAction?.();
      entry.ragdoll?.dispose?.();
      entry.prefabVisuals?.dispose?.();
      if (entry.root?.parent) entry.root.parent.remove(entry.root);
      if (entry.mesh) disposeObjectTree(entry.mesh);
      else if (entry.root) disposeObjectTree(entry.root);
    }
    npcs.clear();
  }

  return {
    /** @returns {Array<{ actorId: string, root: THREE.Object3D, hitRoot: THREE.Object3D|null, ragdolled: boolean }>} */
    list() {
      return [...npcs.values()].map((n) => ({
        actorId: n.actorId,
        root: n.root,
        hitRoot: n.mesh || null,
        ragdolled: n.ragdolled,
      }));
    },

    update(dt) {
      if (disposed) return;
      const step = Math.max(0, Number(dt) || 0);
      for (const npc of npcs.values()) {
        if (npc.ragdolled) {
          npc.ragdoll?.step?.(step);
          const hits = npc.ragdoll?.consumeEnvironmentHits?.() || [];
          if (typeof onBodyHit === 'function') {
            for (const hit of hits) onBodyHit(hit);
          }
        } else {
          npc.mixer?.update?.(step);
        }
        npc.prefabVisuals?.updateBoneBinds?.(npc.mesh);
      }
    },

    /**
     * Hitscan from camera center; first standing NPC goes limp along look.
     * Pass `actorId` to ragdoll the NPC already chosen by the Play shot.
     * @param {THREE.Camera} camera
     * @param {{ force?: number, actorId?: string, direction?: {x: number, z: number} }} [opts]
     *   `direction` is the shot direction when the shot did not come from the camera.
     * @returns {Promise<boolean>}
     */
    async fire(camera, opts = {}) {
      if (disposed || !camera) return false;
      const actorId = opts.actorId || pickNpcAlongCameraRay(this.list(), camera)?.actorId;
      if (!actorId) return false;
      const npc = npcs.get(actorId);
      if (!npc || npc.ragdolled || npc.ragdolling || !npc.mesh) return false;
      npc.ragdolling = true;
      try {
        const look = opts.direction || camera.getWorldDirection(_look);
        const flat = flattenCameraLookToXZ({ x: look.x, z: look.z });
        const force = THREE.MathUtils.clamp(
          Number.isFinite(opts.force) ? Number(opts.force) : 0.68,
          0,
          1.5,
        );

        npc.mixer?.stopAllAction?.();
        npc.mixer = null;

        const floorY = npc.root.position.y;
        let ragdoll = null;
        try {
          ragdoll = await createPreviewRagdoll(npc.mesh, {
            floorY,
            environmentColliders: physics?.exportStaticColliderSnapshots?.() || [],
            settings: {
              ...(npc.characterDoc?.ragdoll || {}),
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

        npc.ragdoll = ragdoll;
        npc.ragdolled = true;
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
        npc.ragdolling = false;
      }
    },

    /**
     * Put every NPC back on its authored feet pose, standing + looping clip.
     * @returns {Promise<number>} how many NPCs were remounted
     */
    async resetAll() {
      if (disposed) return 0;
      const token = ++resetToken;
      const list = [...npcs.values()];
      let n = 0;
      for (const npc of list) {
        if (disposed || token !== resetToken || !isCurrent()) break;
        const ok = await remountStanding(npc);
        if (ok) n += 1;
      }
      return n;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      resetToken += 1;
      for (const entry of npcs.values()) {
        try { entry.mixer?.stopAllAction?.(); } catch { /* ignore */ }
        try { entry.ragdoll?.dispose?.(); } catch { /* ignore */ }
        try { entry.prefabVisuals?.dispose?.(); } catch { /* ignore */ }
        if (entry.root?.parent) entry.root.parent.remove(entry.root);
        try {
          if (entry.mesh) disposeObjectTree(entry.mesh);
          else if (entry.root) disposeObjectTree(entry.root);
        } catch { /* ignore */ }
      }
      npcs.clear();
    },
  };
}

export { RAGDOLL_SHOVE_SPEED_PER_UNIT };
