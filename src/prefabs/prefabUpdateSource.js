/**
 * Update Source: turn one placed instance back into its prefab's definition. Engine-neutral and pure.
 *
 * Only the actor layout is replaced. Health, Player, Enemy, Weapon, sockets and the parent link stay,
 * template ids stay so other instances and children keep matching, and the prefab keeps its own first
 * root position and rotation (those belong to each placement). A child prefab stores what it changes
 * from its parent.
 */
import { createId } from '../core/ids.js';
import { getWorldTransform } from '../core/hierarchy.js';
import { matrixToTransform, mat4Invert, mat4Multiply, transformToMatrix } from '../core/math3d.js';
import { normalizePrefabDefinition } from './PrefabDefinition.js';
import {
  getInstanceActors,
  instanceRotation,
  readRootTransform,
  wouldCreatePrefabCycle,
} from './prefabOps.js';
import { isPrefabInstance, parentProblem, resolvePrefabInstance } from './prefabInstance.js';
import { diffPrefabActors, isActorOverrideKey, mergedRootTemplateIds } from './prefabActorOverrides.js';

const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
const ONE = Object.freeze({ x: 1, y: 1, z: 1 });

// World math leaves float noise that would read as a change.
const tidy = (v) => ({
  x: Math.round(v.x * 1e6) / 1e6,
  y: Math.round(v.y * 1e6) / 1e6,
  z: Math.round(v.z * 1e6) / 1e6,
});

/** The instance's actors plus anything the designer parented under them. */
function instanceTree(world, instanceId) {
  const ids = new Set(getInstanceActors(world, instanceId).map((a) => a.id));
  const sockets = new Map((world.sockets || []).map((s) => [s.id, s]));
  let grew = true;
  while (grew) {
    grew = false;
    for (const actor of world.actors) {
      if (ids.has(actor.id) || !actor.parentId) continue;
      const socket = sockets.get(actor.parentId);
      if (ids.has(actor.parentId) || (socket && ids.has(socket.parentId))) {
        ids.add(actor.id);
        grew = true;
      }
    }
  }
  return world.actors.filter((a) => ids.has(a.id));
}

/** Express a root's world transform in the prefab's own space. */
function toPrefabSpace(xform, reference) {
  const offset = {
    x: xform.position.x - reference.instance.position.x,
    y: xform.position.y - reference.instance.position.y,
    z: xform.position.z - reference.instance.position.z,
  };
  let local = { position: offset, rotation: xform.rotation };
  const turn = reference.turn;
  if (turn.x || turn.y || turn.z) {
    local = matrixToTransform(mat4Multiply(
      mat4Invert(transformToMatrix({ position: ZERO, rotation: turn, scale: ONE })),
      transformToMatrix({ position: offset, rotation: xform.rotation, scale: ONE }),
    ));
  }
  return {
    position: tidy({
      x: reference.authored.position.x + local.position.x,
      y: reference.authored.position.y + local.position.y,
      z: reference.authored.position.z + local.position.z,
    }),
    rotation: tidy(local.rotation),
    scale: tidy(xform.scale),
  };
}

/**
 * @returns {{ ok: false, error: string } | { ok: true, definition: object, apply: (world) => void }}
 * `apply` links designer-added parts to the instance and clears its recorded overrides, so the
 * following sync rebuilds it from the new source without duplicating anything.
 */
export function planPrefabSourceUpdate(world, instanceId, { raw, parent = null, getDefinition } = {}) {
  const source = normalizePrefabDefinition(raw);
  if (!source) return { ok: false, error: 'Prefab source not available' };
  const child = isPrefabInstance(source);
  const problem = child ? parentProblem(source, parent) : null;
  if (problem) return { ok: false, error: problem.message };
  const effective = child ? resolvePrefabInstance(source, parent).definition : source;

  const tree = instanceTree(world, instanceId);
  if (!tree.length) return { ok: false, error: 'Selection is not a prefab instance' };

  const templateOf = new Map();
  const taken = new Set();
  const added = new Set();
  for (const actor of tree) {
    const link = actor.prefab;
    let tid = null;
    if (link?.instanceId === instanceId && link.prefabId === source.id) tid = link.templateId;
    else if (link?.ownerInstanceId === instanceId) tid = link.ownerTemplateId;
    // A copied part carries its original's id, so it counts as a new one.
    if (!tid || taken.has(tid)) {
      tid = createId('tpl');
      added.add(actor.id);
    }
    taken.add(tid);
    templateOf.set(actor.id, tid);
  }

  const sockets = new Map((world.sockets || []).map((s) => [s.id, s]));
  const parentTemplate = (actor) => {
    if (!actor.parentId) return null;
    if (templateOf.has(actor.parentId)) return templateOf.get(actor.parentId);
    const socket = sockets.get(actor.parentId);
    if (!socket) return null;
    if (socket.instanceId === instanceId && socket.templateId) return socket.templateId;
    return templateOf.get(socket.parentId) || null;
  };

  const roots = tree.filter((a) => !parentTemplate(a));
  const referenceActor = effective.rootTemplateIds
    .map((tid) => roots.find((a) => templateOf.get(a.id) === tid))
    .find(Boolean) || roots[0];
  const authored = effective.actors.find((a) => a.id === templateOf.get(referenceActor.id))?.transform
    || { position: ZERO, rotation: ZERO };
  const instance = readRootTransform(referenceActor, world);
  const reference = {
    instance,
    authored,
    turn: instanceRotation(instance.rotation, authored.rotation),
  };

  const nested = new Set();
  const captured = tree.map((actor) => {
    const json = actor.toJSON();
    json.id = templateOf.get(actor.id);
    json.parentId = parentTemplate(actor);
    delete json.authoringLayerId;
    const own = json.prefab?.prefabId === source.id && json.prefab.instanceId === instanceId;
    if (json.prefab && !own) {
      nested.add(json.prefab.prefabId);
      const { prefabId, templateId, isRoot } = json.prefab;
      json.prefab = { prefabId, templateId: templateId || null, isRoot: Boolean(isRoot) };
    } else {
      delete json.prefab;
    }
    if (!json.parentId) {
      const xform = toPrefabSpace(readRootTransform(actor, world), reference);
      if (actor === referenceActor) {
        // Exactly the authored values, not a round trip through world math.
        xform.position = { ...authored.position };
        xform.rotation = { ...authored.rotation };
      }
      json.transform = xform;
    } else if (actor.parentId && !templateOf.has(actor.parentId)
      && sockets.get(actor.parentId)?.instanceId !== instanceId) {
      // A nested instance's socket does not exist in this prefab: re-express on its owner.
      const owner = world.getActor(sockets.get(actor.parentId).parentId);
      const local = matrixToTransform(mat4Multiply(
        mat4Invert(transformToMatrix(getWorldTransform(owner, world))),
        transformToMatrix(getWorldTransform(actor, world)),
      ));
      json.transform = {
        position: tidy(local.position),
        rotation: tidy(local.rotation),
        scale: tidy(local.scale),
      };
    }
    return json;
  });

  if (wouldCreatePrefabCycle(source.id, [...nested], getDefinition)) {
    return { ok: false, error: 'Circular prefab dependency rejected' };
  }

  const order = new Map(effective.actors.map((a, index) => [a.id, index]));
  captured.sort((a, b) => (order.get(a.id) ?? order.size) - (order.get(b.id) ?? order.size));

  let definition;
  if (child) {
    const kept = Object.entries(source.overrides)
      .filter(([key]) => !isActorOverrideKey(key)
        && !['actors', 'rootTemplateIds', 'nestedPrefabIds'].includes(key));
    definition = normalizePrefabDefinition({
      ...source,
      overrides: { ...Object.fromEntries(kept), ...diffPrefabActors(parent.actors, captured) },
      updatedAt: Date.now(),
    });
  } else {
    definition = normalizePrefabDefinition({
      ...source,
      actors: captured,
      rootTemplateIds: mergedRootTemplateIds(effective.rootTemplateIds, captured),
      nestedPrefabIds: [...nested],
      updatedAt: Date.now(),
    });
  }

  const apply = (target) => {
    for (const [actorId, templateId] of templateOf) {
      const actor = target.getActor(actorId);
      if (!actor) continue;
      if (added.has(actorId)) {
        actor.prefab = actor.prefab && actor.prefab.instanceId !== instanceId
          ? {
            ...actor.prefab,
            ownerPrefabId: source.id,
            ownerInstanceId: instanceId,
            ownerTemplateId: templateId,
          }
          : {
            prefabId: source.id,
            instanceId,
            templateId,
            isRoot: !captured.find((a) => a.id === templateId)?.parentId,
          };
      }
      if (actor.prefab?.instanceId === instanceId && actor.prefab.overrides) {
        actor.prefab.overrides = {};
      }
    }
  };

  return { ok: true, definition, apply };
}
