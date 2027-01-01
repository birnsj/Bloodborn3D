/**
 * First-person equipped Weapon prefab visuals (meters).
 * Actors stay visual-only: no Play colliders, and hitscan still uses the camera ray.
 */
import * as THREE from 'three';
import { Actor } from '../../core/Actor.js';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { createComponentFromJSON } from '../../components/componentRegistry.js';
import { inspectGeometryUvChannels } from '../../assets/textureUvChannels.js';
import { createThreeMaterial, assetUrl } from '../materialFactory.js';
import { buildStaticMeshVisual } from '../createThreeStaticMesh.js';
import { createThreePrimitiveVisual } from '../createThreePrimitive.js';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import { disposeObjectTree } from '../gpuResources.js';
import { findGripSocket, normalizePrefabSockets } from '../../prefabs/prefabSockets.js';

const IDENTITY_ATTACH = Object.freeze({
  position: Object.freeze({ x: 0, y: 0, z: 0 }),
  rotation: Object.freeze({ x: 0, y: 0, z: 0 }),
  scale: Object.freeze({ x: 1, y: 1, z: 1 }),
});

/** Camera layer for first-person weapon meshes. World, atmosphere, shadows, and planar passes stay on the default layers. */
export const FIRST_PERSON_WEAPON_LAYER = 3;
export const WEAPON_HOLD_NAME = 'PlayerPawn.weaponHold';
/** Identity parent of the hold. Procedural lag writes this node; weaponAttach stays on the hold. */
export const WEAPON_MOTION_NAME = 'PlayerPawn.weaponMotion';
/** Identity child of the hold. Fire clips move this node; weaponAttach stays on the hold. */
export const WEAPON_ANIM_ROOT_NAME = 'equipped-weapon-anim';
/** Parent of the anim root. Grip alignment writes this node so clips can still rest at identity. */
export const WEAPON_GRIP_NODE_NAME = 'equipped-weapon-grip';

function vec3(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const num = (value, fallbackValue) => (Number.isFinite(Number(value)) ? Number(value) : fallbackValue);
  return {
    x: num(src.x, fallback.x),
    y: num(src.y, fallback.y),
    z: num(src.z, fallback.z),
  };
}

/** Apply Player.weaponAttach using editor units and degrees. */
export function applyWeaponAttachPose(object, attach) {
  if (!object) return;
  const src = attach && typeof attach === 'object' ? attach : IDENTITY_ATTACH;
  const position = vec3(src.position, IDENTITY_ATTACH.position);
  const rotation = vec3(src.rotation, IDENTITY_ATTACH.rotation);
  const scale = vec3(src.scale, IDENTITY_ATTACH.scale);
  object.position.set(toMeters(position.x), toMeters(position.y), toMeters(position.z));
  object.rotation.set(
    THREE.MathUtils.degToRad(rotation.x),
    THREE.MathUtils.degToRad(rotation.y),
    THREE.MathUtils.degToRad(rotation.z),
  );
  object.scale.set(scale.x || 1, scale.y || 1, scale.z || 1);
}

function roundPose(value) {
  return Math.round(Number(value) * 1e6) / 1e6;
}

/** Read Player.weaponAttach from a hold node (editor units and degrees). */
export function readWeaponAttachPose(object) {
  if (!object) return null;
  return {
    position: {
      x: roundPose(toEditorUnits(object.position.x)),
      y: roundPose(toEditorUnits(object.position.y)),
      z: roundPose(toEditorUnits(object.position.z)),
    },
    rotation: {
      x: roundPose(THREE.MathUtils.radToDeg(object.rotation.x)),
      y: roundPose(THREE.MathUtils.radToDeg(object.rotation.y)),
      z: roundPose(THREE.MathUtils.radToDeg(object.rotation.z)),
    },
    scale: {
      x: roundPose(object.scale.x),
      y: roundPose(object.scale.y),
      z: roundPose(object.scale.z),
    },
  };
}

function applyActorPose(object, actor) {
  const t = actor.transform || {};
  const p = t.position || {};
  const r = t.rotation || {};
  const s = t.scale || {};
  object.position.set(toMeters(p.x || 0), toMeters(p.y || 0), toMeters(p.z || 0));
  object.rotation.set(
    THREE.MathUtils.degToRad(r.x || 0),
    THREE.MathUtils.degToRad(r.y || 0),
    THREE.MathUtils.degToRad(r.z || 0),
  );
  object.scale.set(s.x ?? 1, s.y ?? 1, s.z ?? 1);
  object.visible = actor.visible !== false;
}

function stampWeaponVisual(root, { firstPersonLayer = true } = {}) {
  root?.traverse?.((obj) => {
    if (firstPersonLayer) obj.layers.set(FIRST_PERSON_WEAPON_LAYER);
    if (!obj.isMesh && !obj.isPoints && !obj.isLine && !obj.isSprite) return;
    obj.userData.pickable = false;
    obj.userData.bbEquippedWeaponVisual = true;
    if (firstPersonLayer) obj.frustumCulled = false;
    obj.raycast = () => {};
    if (obj.isMesh && firstPersonLayer) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
}

function mapResolverFrom(assetResolver) {
  return (assetId) => {
    if (assetResolver?.getTextureAsset) {
      const src = assetResolver.getTextureAsset(assetId);
      if (!src?.url) return null;
      return { url: assetUrl(src.url) || src.url, meta: src.meta, path: src.path };
    }
    const path = assetResolver?.getTextureUrl?.(assetId);
    return path ? (assetUrl(path) || path) : null;
  };
}

async function createMaterialFromResolver(assetResolver, materialId, meshHint = null) {
  if (!materialId || !assetResolver?.getMaterialDefinition) return null;
  const def = await assetResolver.getMaterialDefinition(materialId);
  if (!def) return null;
  const uvChannels = meshHint ? inspectGeometryUvChannels(meshHint).channels : [];
  return createThreeMaterial(def, mapResolverFrom(assetResolver), {
    availableUvChannels: uvChannels,
  });
}

function applySocketPose(object, socket) {
  object.position.set(
    toMeters(socket.position?.x || 0),
    toMeters(socket.position?.y || 0),
    toMeters(socket.position?.z || 0),
  );
  object.rotation.set(
    THREE.MathUtils.degToRad(socket.rotation?.x || 0),
    THREE.MathUtils.degToRad(socket.rotation?.y || 0),
    THREE.MathUtils.degToRad(socket.rotation?.z || 0),
  );
  object.scale.set(
    socket.scale?.x || 1,
    socket.scale?.y || 1,
    socket.scale?.z || 1,
  );
}

/** Named socket nodes on a built weapon. Clip tracks still use actor ids. */
export function syncWeaponSocketNodes(actorsRoot, sockets) {
  if (!actorsRoot) return [];
  const list = normalizePrefabSockets(sockets);
  const keep = new Set(list.map((socket) => socket.id));
  const stale = [];
  actorsRoot.traverse((obj) => {
    if (obj !== actorsRoot && obj.userData?.bbPrefabSocket && !keep.has(obj.name)) stale.push(obj);
  });
  for (const node of stale) {
    node.parent?.remove(node);
  }
  const nodes = [];
  for (const socket of list) {
    let node = actorsRoot.getObjectByName(socket.id);
    if (!node || !node.userData?.bbPrefabSocket) {
      node = new THREE.Group();
      node.name = socket.id;
      node.userData.bbPrefabSocket = true;
    }
    node.userData.prefabSocketName = socket.name;
    applySocketPose(node, socket);
    const parent = socket.parentId ? actorsRoot.getObjectByName(socket.parentId) : actorsRoot;
    (parent || actorsRoot).add(node);
    nodes.push(node);
  }
  return nodes;
}

/**
 * Place the weapon so the Grip socket meets the hold origin.
 * Writes `gripRoot` only; the anim root stays identity for clips.
 */
export function alignWeaponGripToHold(hold, gripRoot, sockets) {
  if (!hold || !gripRoot) return false;
  gripRoot.position.set(0, 0, 0);
  gripRoot.quaternion.identity();
  gripRoot.scale.set(1, 1, 1);
  const grip = findGripSocket(sockets);
  if (!grip) return false;
  const node = hold.getObjectByName(grip.id);
  if (!node) return false;
  hold.updateMatrixWorld(true);
  const relative = new THREE.Matrix4()
    .copy(hold.matrixWorld)
    .invert()
    .multiply(node.matrixWorld);
  relative.invert().decompose(gripRoot.position, gripRoot.quaternion, gripRoot.scale);
  return true;
}

export function createEquippedWeaponActorVisuals({ firstPersonLayer = true } = {}) {
  const root = new THREE.Group();
  root.name = 'equipped-weapon-actors';
  let generation = 0;
  const stamp = (node) => {
    stampWeaponVisual(node, { firstPersonLayer });
  };

  return {
    root,
    async sync({ definition, assetResolver, isCurrent = () => true }) {
      const token = ++generation;
      if (!definition?.actors?.length) {
        this.disposeChildren();
        return root;
      }
      const actors = (definition.actors || []).map((json) => Actor.fromJSON(json, createComponentFromJSON));
      const nodes = new Map();
      const nodeName = (actor) => actor.id;
      for (const actor of actors) {
        if (!isCurrent() || token !== generation) return root;
        const name = nodeName(actor);
        let node = root.getObjectByName(name);
        if (!node) {
          node = new THREE.Group();
          node.name = name;
          const mesh = actor.getComponent?.('StaticMesh');
          const primitive = actor.getComponent?.('PrimitiveMesh');
          const particleId = actor.getComponent?.('ParticleEmitter')?.particleAssetId || null;
          if (mesh?.assetId && assetResolver?.getMeshUrl) {
            const built = await buildStaticMeshVisual(mesh, {
              resolveMeshUrl: (assetId) => {
                const path = assetResolver.getMeshUrl(assetId);
                return path ? (assetUrl(path) || path) : null;
              },
              createMaterial: (materialId, meshHint) => (
                createMaterialFromResolver(assetResolver, materialId, meshHint)
              ),
            });
            if (!isCurrent() || token !== generation) {
              built?.dispose?.();
              return root;
            }
            if (built?.root) {
              node.add(built.root);
              node.userData.disposeVisual = built.dispose;
            }
          } else if (primitive) {
            const built = await createThreePrimitiveVisual(primitive, {
              createMaterial: (materialId) => createMaterialFromResolver(assetResolver, materialId),
            });
            if (!isCurrent() || token !== generation) {
              built?.dispose?.();
              return root;
            }
            if (built?.root) {
              node.add(built.root);
              node.userData.disposeVisual = built.dispose;
            }
          } else if (particleId && assetResolver?.getParticleDefinition) {
            const def = await assetResolver.getParticleDefinition(particleId);
            if (!isCurrent() || token !== generation) return root;
            if (def) {
              const visual = await createParticleEmitterVisual(def, {
                resolveTextureUrl: assetResolver.getTextureUrl,
                editMode: false,
              });
              if (!isCurrent() || token !== generation) {
                visual?.dispose?.();
                return root;
              }
              if (visual?.root) {
                node.add(visual.root);
                node.userData.disposeVisual = visual.dispose;
              }
            }
          }
          stamp(node);
        }
        applyActorPose(node, actor);
        nodes.set(actor.id, node);
      }
      // Sockets find their parent actors through the root.
      for (const node of nodes.values()) {
        if (!node.parent) root.add(node);
      }
      syncWeaponSocketNodes(root, definition.sockets);
      for (const actor of actors) {
        const node = nodes.get(actor.id);
        if (!node) continue;
        const parent = actor.parentId
          ? (nodes.get(actor.parentId) || root.getObjectByName(actor.parentId))
          : root;
        (parent || root).add(node);
      }
      const keep = new Set(actors.map((actor) => nodeName(actor)));
      for (const socket of normalizePrefabSockets(definition.sockets)) keep.add(socket.id);
      for (const child of [...root.children]) {
        if (keep.has(child.name)) continue;
        child.userData.disposeVisual?.();
        disposeObjectTree(child);
        root.remove(child);
      }
      return root;
    },
    disposeChildren() {
      for (const child of [...root.children]) {
        child.userData.disposeVisual?.();
        disposeObjectTree(child);
        root.remove(child);
      }
    },
    dispose() {
      generation += 1;
      this.disposeChildren();
      if (root.parent) root.parent.remove(root);
    },
  };
}

function createWeaponHoldRig({ firstPersonLayer }) {
  const motion = new THREE.Group();
  motion.name = WEAPON_MOTION_NAME;
  const hold = new THREE.Group();
  hold.name = WEAPON_HOLD_NAME;
  motion.add(hold);
  const gripRoot = new THREE.Group();
  gripRoot.name = WEAPON_GRIP_NODE_NAME;
  hold.add(gripRoot);
  const animRoot = new THREE.Group();
  animRoot.name = WEAPON_ANIM_ROOT_NAME;
  gripRoot.add(animRoot);
  const visuals = createEquippedWeaponActorVisuals({ firstPersonLayer });
  animRoot.add(visuals.root);
  stampWeaponVisual(motion, { firstPersonLayer });
  const detach = () => {
    visuals.dispose();
    if (animRoot.parent) animRoot.parent.remove(animRoot);
    if (gripRoot.parent) gripRoot.parent.remove(gripRoot);
    if (hold.parent) hold.parent.remove(hold);
    if (motion.parent) motion.parent.remove(motion);
  };
  return { motion, hold, gripRoot, animRoot, visuals, detach };
}

async function finishWeaponAttach({
  parent,
  definition,
  weaponAttach,
  assetResolver,
  isCurrent,
  firstPersonLayer,
}) {
  if (!parent || !definition?.actors?.length) return null;
  const rig = createWeaponHoldRig({ firstPersonLayer });
  applyWeaponAttachPose(rig.hold, weaponAttach);
  parent.add(rig.motion);
  try {
    await rig.visuals.sync({ definition, assetResolver, isCurrent });
    alignWeaponGripToHold(rig.hold, rig.gripRoot, definition.sockets);
    stampWeaponVisual(rig.motion, { firstPersonLayer });
  } catch {
    rig.detach();
    return null;
  }
  if (!isCurrent()) {
    rig.detach();
    return null;
  }
  return {
    hold: rig.hold,
    motion: rig.motion,
    gripRoot: rig.gripRoot,
    animRoot: rig.animRoot,
    dispose() {
      rig.detach();
    },
  };
}

/**
 * Parent a weapon hold node to the first-person camera and draw the resolved prefab actors.
 * @returns {Promise<{ hold: THREE.Group, dispose: Function }|null>}
 */
export async function attachEquippedWeaponVisuals({
  camera,
  definition,
  weaponAttach = null,
  assetResolver = null,
  isCurrent = () => true,
} = {}) {
  return finishWeaponAttach({
    parent: camera,
    definition,
    weaponAttach,
    assetResolver,
    isCurrent,
    firstPersonLayer: true,
  });
}

/**
 * Parent a weapon hold node to a world object (a Character Prefab socket, later a
 * third-person Player hand). Same Grip / Muzzle / clip graph as the camera hold,
 * without the first-person overlay layer.
 */
export async function attachWorldWeaponVisuals({
  parent,
  definition,
  weaponAttach = null,
  assetResolver = null,
  isCurrent = () => true,
} = {}) {
  return finishWeaponAttach({
    parent,
    definition,
    weaponAttach,
    assetResolver,
    isCurrent,
    firstPersonLayer: false,
  });
}
