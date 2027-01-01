/**
 * Isolated editor map: World + HistoryStack + selection. Sky Works and Characters
 * each hold one of these so the Level editor stays on the open game map.
 */
import { World } from '../../core/World.js';
import { createId } from '../../core/ids.js';
import { HistoryStack } from '../history/HistoryStack.js';
import {
  AddActorsCommand,
  CompositeCommand,
  RemoveActorsCommand,
  RenameActorCommand,
  ReparentActorsCommand,
  SetActorOrderCommand,
  SetNpcCharacterPropertiesCommand,
  ReplaceActorsCommand,
  SetStaticMeshPropertiesCommand,
  SetTransformsCommand,
  SetWorldSocketsCommand,
} from '../history/commands.js';
import { createStaticMeshActor } from '../meshFactory.js';
import { createCharacterPrefabMeshActor } from '../../characters/characterPrefabMesh.js';
import { createParticleEmitterActor } from '../particleEmitterFactory.js';
import { createNpcCharacterActor } from '../npcCharacterFactory.js';
import { createCellActor } from '../cellFactory.js';
import { createPrimitiveMeshActor, defaultPrimitiveMeshName } from '../primitiveMeshFactory.js';
import { reparentActor } from '../../core/hierarchy.js';
import { nextOwnedMapActorName, planOwnedMapActorPlace, planOwnedMapSocketPlace } from './ownedMapHierarchy.js';
import {
  detachActorsFromSocket,
  getWorldSocket,
  IDENTITY_LOCAL_TRANSFORM,
  planDuplicatedSockets,
} from '../../prefabs/prefabSocketParenting.js';
import { instantiatePrefab } from '../../prefabs/prefabOps.js';
import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { cloneLevelSockets } from '../../serialization/levelSockets.js';
import { findSkyboxActor } from '../../rules/skyboxActorRule.js';
import { buildPropertyPatch, propertySnapshotsEqual } from '../propertyEditing.js';

function fingerprint(world) {
  return JSON.stringify(serializeLevel(world));
}

export function createOwnedMapSession({ allowSkyboxActor = false } = {}) {
  let world = new World({ name: 'Untitled Map', schemaVersion: 2 });
  let selectedActorIds = [];
  let revision = 0;
  let savedFingerprint = fingerprint(world);
  const listeners = new Set();
  const history = new HistoryStack({
    onChange: () => bump(),
  });

  const notify = () => {
    for (const fn of listeners) fn();
  };

  const bump = () => {
    revision += 1;
    notify();
  };

  const execute = (command, selectIds = null) => {
    history.execute(command);
    if (selectIds) selectedActorIds = [...selectIds];
    bump();
  };

  return {
    get world() { return world; },
    get revision() { return revision; },
    get selectedActorIds() { return selectedActorIds; },
    get canUndo() { return history.canUndo; },
    get canRedo() { return history.canRedo; },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot() {
      return {
        world,
        revision,
        selectedActorIds: [...selectedActorIds],
        actors: world.actors.map((actor) => ({
          id: actor.id,
          name: actor.name,
          position: { ...actor.transform.position },
        })),
        sockets: cloneLevelSockets(world.sockets),
        dirty: fingerprint(world) !== savedFingerprint,
        canUndo: history.canUndo,
        canRedo: history.canRedo,
        undoCount: history.undoStack.length,
      };
    },
    load(levelData) {
      world = deserializeLevel(levelData);
      selectedActorIds = [];
      history.undoStack.length = 0;
      history.redoStack.length = 0;
      savedFingerprint = fingerprint(world);
      bump();
      return world;
    },
    loadActors(actorJson, name, sockets = []) {
      world = deserializeLevel({
        schemaVersion: 2,
        name: name || 'Untitled Map',
        actors: Array.isArray(actorJson) ? actorJson : [],
        sockets: Array.isArray(sockets) ? sockets : [],
      });
      selectedActorIds = [];
      history.undoStack.length = 0;
      history.redoStack.length = 0;
      savedFingerprint = fingerprint(world);
      bump();
      return world;
    },
    loadEmpty(name) {
      world = new World({ name: name || 'Untitled Map', schemaVersion: 2 });
      selectedActorIds = [];
      history.undoStack.length = 0;
      history.redoStack.length = 0;
      savedFingerprint = '';
      bump();
      return world;
    },
    serialize() {
      if (!allowSkyboxActor && findSkyboxActor(world)) {
        throw new Error('A sky scene cannot hold a Skybox actor');
      }
      return serializeLevel(world);
    },
    markSaved() {
      savedFingerprint = fingerprint(world);
      notify();
    },
    isDirty() {
      return fingerprint(world) !== savedFingerprint;
    },
    selectActor(id, { additive = false } = {}) {
      if (!id) {
        selectedActorIds = [];
      } else if (additive) {
        selectedActorIds = selectedActorIds.includes(id)
          ? selectedActorIds.filter((x) => x !== id)
          : [...selectedActorIds, id];
      } else {
        selectedActorIds = [id];
      }
      notify();
    },
    selectAllActors() {
      selectedActorIds = world.actors.map((actor) => actor.id);
      notify();
    },
    placeMeshAsset(asset, position, options = {}) {
      if (!asset?.id) return null;
      const actor = createStaticMeshActor({
        assetId: asset.id,
        name: asset.name || 'Static Mesh',
        position: position || { x: 0, y: 50, z: 0 },
        rotation: options.rotation,
        gridSize: options.gridSize ?? 25,
        snapY: options.snapY ?? false,
        contentOffset: options.contentOffset ?? asset?.meta?.defaultContentOffset ?? null,
      });
      if (options.parentId && getWorldSocket(world, options.parentId)) {
        actor.parentId = options.parentId;
        actor.transform.copyFrom(IDENTITY_LOCAL_TRANSFORM);
      }
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place mesh',
      }), [actor.id]);
      return actor;
    },
    placeUnassignedMesh({ skeletal = false, parentId = null } = {}) {
      const actor = createCharacterPrefabMeshActor({
        skeletal,
        parentId,
        name: nextOwnedMapActorName(world, skeletal ? 'Skeletal Mesh' : 'Static Mesh'),
      });
      if (parentId && getWorldSocket(world, parentId)) {
        actor.transform.copyFrom(IDENTITY_LOCAL_TRANSFORM);
      }
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: skeletal ? 'Add Skeletal Mesh' : 'Add Static Mesh',
      }), [actor.id]);
      return actor;
    },
    updateSelectedStaticMesh(partial = {}) {
      const actorId = selectedActorIds[selectedActorIds.length - 1];
      const actor = actorId ? world.getActor(actorId) : null;
      const mesh = actor?.getComponent?.('StaticMesh');
      if (!mesh || !partial || typeof partial !== 'object') return false;
      const { before, after } = buildPropertyPatch(mesh, partial);
      if (propertySnapshotsEqual(before, after)) return false;
      execute(new SetStaticMeshPropertiesCommand({
        world,
        actorId,
        before,
        after,
        label: 'Assign mesh',
      }));
      return true;
    },
    placeNpcCharacter(position, options = {}) {
      const actor = createNpcCharacterActor({
        name: options.name || 'NPC Character',
        characterId: options.characterId || null,
        animationId: options.animationId || null,
        loop: options.loop !== false,
        materialId: options.materialId,
        position: position || { x: 0, y: 0, z: 0 },
        rotation: options.rotation,
        gridSize: options.gridSize ?? 25,
        snapY: options.snapY ?? false,
      });
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place NPC Character',
      }), [actor.id]);
      return actor;
    },
    updateSelectedNpcCharacter(partial = {}) {
      const actorId = selectedActorIds[selectedActorIds.length - 1];
      const actor = actorId ? world.getActor(actorId) : null;
      const npc = actor?.getComponent?.('NpcCharacter');
      if (!npc || !partial || typeof partial !== 'object') return false;
      const { before, after } = buildPropertyPatch(npc, partial);
      if (propertySnapshotsEqual(before, after)) return false;
      execute(new SetNpcCharacterPropertiesCommand({
        world,
        actorId,
        before,
        after,
        label: 'Edit NPC character',
      }), [actorId]);
      return true;
    },
    placeParticleAsset(asset, position, options = {}) {
      const actor = createParticleEmitterActor({
        name: asset?.name || 'Particle Emitter',
        particleAssetId: asset?.id || null,
        position: position || { x: 0, y: 50, z: 0 },
        rotation: options.rotation,
        gridSize: options.gridSize ?? 25,
        snapY: options.snapY ?? false,
      });
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place Particle Emitter',
      }), [actor.id]);
      return actor;
    },
    async placePrefabAsset(definition, position, _options = {}) {
      if (!definition) return null;
      const placed = instantiatePrefab(definition, world, {
        position: position || { x: 0, y: 0, z: 0 },
      });
      const actorsJson = placed.actors.map((a) => a.toJSON());
      for (const a of placed.actors) world.removeActor(a.id);
      execute(new AddActorsCommand({
        world,
        actorsJson,
        label: `Place prefab ${definition.name || ''}`.trim(),
      }), actorsJson[0] ? [actorsJson[0].id] : []);
      return placed.actors[0] || null;
    },
    previewActorPositions(updates) {
      for (const u of updates || []) {
        const actor = world.getActor(u.actorId);
        if (actor && u.position) actor.transform.position = { ...u.position };
      }
      notify();
    },
    previewActorLocalTransforms(updates) {
      for (const u of updates || []) {
        const actor = world.getActor(u.actorId);
        if (!actor) continue;
        if (u.rotation) actor.transform.rotation = { ...u.rotation };
        if (u.scale) actor.transform.scale = { ...u.scale };
        if (u.position) actor.transform.position = { ...u.position };
      }
      notify();
    },
    commitTransforms(changes, label = 'Move') {
      if (!changes?.length) return;
      execute(new SetTransformsCommand({ world, changes, label }));
    },
    duplicateSelected({ offset = null, label = 'Duplicate' } = {}) {
      const dx = offset ? Number(offset.x) || 0 : 25;
      const dy = offset ? Number(offset.y) || 0 : 0;
      const dz = offset ? Number(offset.z) || 0 : 0;
      const sources = selectedActorIds.map((id) => world.getActor(id)).filter(Boolean);
      const idMap = new Map(sources.map((actor) => [actor.id, createId('actor')]));
      // Copies of one placed prefab form a new instance instead of joining the source one.
      const instanceIds = new Map();
      const instanceId = (oldId) => {
        if (!instanceIds.has(oldId)) instanceIds.set(oldId, createId('pinst'));
        return instanceIds.get(oldId);
      };
      for (const actor of sources) {
        if (actor.prefab?.instanceId) instanceId(actor.prefab.instanceId);
        if (actor.prefab?.ownerInstanceId) instanceId(actor.prefab.ownerInstanceId);
      }
      const plan = planDuplicatedSockets(world, idMap, instanceIds, () => createId('pinst'));
      const copies = sources.map((actor) => {
        const json = structuredClone(actor.toJSON());
        json.id = idMap.get(actor.id);
        json.name = `${actor.name || 'Actor'} Copy`;
        if (json.prefab?.instanceId) json.prefab.instanceId = instanceId(json.prefab.instanceId);
        if (json.prefab?.ownerInstanceId) json.prefab.ownerInstanceId = instanceId(json.prefab.ownerInstanceId);
        const nextParent = plan.remapParent(json.parentId);
        const keepParent = nextParent && (idMap.has(json.parentId) || getWorldSocket(world, json.parentId) || String(json.parentId || '').includes('::'));
        if (keepParent) {
          json.parentId = nextParent;
        } else {
          json.parentId = null;
          json.transform.position = {
            x: (json.transform.position?.x || 0) + dx,
            y: (json.transform.position?.y || 0) + dy,
            z: (json.transform.position?.z || 0) + dz,
          };
        }
        for (const comp of json.components || []) comp.id = createId('comp');
        return json;
      });
      if (!copies.length) return [];
      const ids = copies.map((c) => c.id);
      execute(new AddActorsCommand({ world, actorsJson: copies, sockets: plan.sockets, label }), ids);
      return ids;
    },
    deleteSelected() {
      if (!selectedActorIds.length) return;
      execute(new RemoveActorsCommand({ world, actorIds: selectedActorIds, label: 'Delete actors' }));
      selectedActorIds = [];
      notify();
    },
    renameActor(id, name) {
      const actor = world.getActor(id);
      if (!actor) return;
      const next = String(name || '').trim() || actor.name;
      if (next === actor.name) return;
      execute(new RenameActorCommand({
        world,
        actorId: id,
        before: actor.name,
        after: next,
      }));
    },
    placePrimitive(primitive = 'box', { parentId = null } = {}) {
      let actor;
      try {
        actor = createPrimitiveMeshActor({
          primitive,
          name: nextOwnedMapActorName(world, defaultPrimitiveMeshName(primitive)),
          position: { x: 0, y: 0, z: 0 },
          snapY: false,
        });
      } catch {
        return null;
      }
      if (parentId && world.getActor(parentId)) actor.parentId = parentId;
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: `Add ${defaultPrimitiveMeshName(primitive)}`,
      }), [actor.id]);
      return actor;
    },
    addFolder({ name = 'Folder', parentId = null } = {}) {
      const folder = createCellActor({
        name: String(name || '').trim() || 'Folder',
        position: { x: 0, y: 0, z: 0 },
        snapY: false,
      });
      if (parentId && world.getActor(parentId)) folder.parentId = parentId;
      execute(new AddActorsCommand({
        world,
        actorsJson: [folder.toJSON()],
        label: 'Add folder',
      }), [folder.id]);
      return folder;
    },
    reparentActorTo(actorId, parentId) {
      const actor = world.getActor(actorId);
      if (!actor) return false;
      const before = {
        parentId: actor.parentId,
        transform: actor.transform.toJSON(),
      };
      const result = reparentActor(actor, parentId || null, world);
      if (!result.ok || !result.changed) return false;
      const after = {
        parentId: actor.parentId,
        transform: actor.transform.toJSON(),
      };
      actor.parentId = before.parentId;
      actor.transform.copyFrom(before.transform);
      execute(new ReparentActorsCommand({
        world,
        changes: [{ actorId, before, after }],
        label: parentId ? 'Parent' : 'Unparent',
      }), [actorId]);
      return true;
    },
    setSockets(next) {
      const list = cloneLevelSockets(next);
      if (JSON.stringify(world.sockets || []) === JSON.stringify(list)) return;
      world.sockets = list;
      bump();
    },
    commitSockets(next, label = 'Edit sockets') {
      const before = cloneLevelSockets(world.sockets);
      const after = cloneLevelSockets(next);
      if (JSON.stringify(before) === JSON.stringify(after)) return false;
      execute(new SetWorldSocketsCommand({ world, before, after, label }));
      return true;
    },
    /**
     * Swap actor and socket lists without wiping HistoryStack or the saved
     * fingerprint. Used when an override Reset must stay undoable.
     */
    replaceActorsAndSockets(actorsJson, sockets, label = 'Reset override') {
      const beforeJson = world.actors.map((actor) => actor.toJSON());
      const afterJson = (Array.isArray(actorsJson) ? actorsJson : []).map((actor) => structuredClone(actor));
      const beforeSockets = cloneLevelSockets(world.sockets);
      const afterSockets = cloneLevelSockets(sockets);
      const commands = [];
      if (JSON.stringify(beforeJson) !== JSON.stringify(afterJson)) {
        commands.push(new ReplaceActorsCommand({
          world,
          beforeJson,
          afterJson,
          label,
        }));
      }
      if (JSON.stringify(beforeSockets) !== JSON.stringify(afterSockets)) {
        commands.push(new SetWorldSocketsCommand({
          world,
          before: beforeSockets,
          after: afterSockets,
          label,
        }));
      }
      if (!commands.length) return false;
      execute(
        commands.length === 1
          ? commands[0]
          : new CompositeCommand({ commands, label }),
      );
      return true;
    },
    removeSocket(socketId) {
      const socket = getWorldSocket(world, socketId);
      if (!socket) return false;
      const beforeSockets = cloneLevelSockets(world.sockets);
      const afterSockets = beforeSockets.filter((entry) => entry.id !== socketId);
      const commands = [];
      const children = (world.actors || []).filter((actor) => actor.parentId === socketId);
      const changes = [];
      for (const actor of children) {
        const before = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        const result = reparentActor(actor, socket.parentId || null, world);
        if (!result.ok) {
          actor.parentId = before.parentId;
          actor.transform.copyFrom(before.transform);
          continue;
        }
        const after = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        actor.parentId = before.parentId;
        actor.transform.copyFrom(before.transform);
        changes.push({ actorId: actor.id, before, after });
      }
      if (changes.length) {
        commands.push(new ReparentActorsCommand({
          world,
          changes,
          label: 'Detach from socket',
        }));
      }
      commands.push(new SetWorldSocketsCommand({
        world,
        before: beforeSockets,
        after: afterSockets,
        label: 'Delete socket',
      }));
      execute(
        commands.length === 1
          ? commands[0]
          : new CompositeCommand({ commands, label: 'Delete socket' }),
      );
      return true;
    },
    detachSocketChildren(socketId) {
      const socket = getWorldSocket(world, socketId);
      if (!socket) return false;
      const children = (world.actors || []).filter((actor) => actor.parentId === socketId);
      if (!children.length) return false;
      const commands = [];
      for (const actor of children) {
        const before = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        const result = reparentActor(actor, socket.parentId || null, world);
        if (!result.ok) continue;
        const after = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        actor.parentId = before.parentId;
        actor.transform.copyFrom(before.transform);
        commands.push(new ReparentActorsCommand({
          world,
          changes: [{ actorId: actor.id, before, after }],
          label: 'Detach from socket',
        }));
      }
      if (!commands.length) {
        detachActorsFromSocket(world, socket);
        bump();
        return true;
      }
      execute(
        commands.length === 1
          ? commands[0]
          : new CompositeCommand({ commands, label: 'Detach from socket' }),
      );
      return true;
    },
    placeActor(dragId, drop) {
      const plan = drop?.socketId
        ? planOwnedMapSocketPlace(world, dragId, drop.socketId)
        : planOwnedMapActorPlace(world, dragId, drop);
      if (!plan) return false;
      const actor = world.getActor(dragId);
      const commands = [];
      if ((actor.parentId || null) !== (plan.parentId || null)) {
        const before = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        const result = reparentActor(actor, plan.parentId || null, world);
        if (!result.ok) return false;
        if (plan.snapIdentity) actor.transform.copyFrom(IDENTITY_LOCAL_TRANSFORM);
        const after = {
          parentId: actor.parentId,
          transform: actor.transform.toJSON(),
        };
        actor.parentId = before.parentId;
        actor.transform.copyFrom(before.transform);
        commands.push(new ReparentActorsCommand({
          world,
          changes: [{ actorId: dragId, before, after }],
          label: plan.parentId ? 'Parent' : 'Unparent',
        }));
      }
      const beforeIds = world.actors.map((a) => a.id);
      if (beforeIds.some((id, i) => id !== plan.afterIds[i])) {
        commands.push(new SetActorOrderCommand({
          world,
          beforeIds,
          afterIds: plan.afterIds,
          label: 'Reorder',
        }));
      }
      if (!commands.length) return false;
      execute(
        commands.length === 1
          ? commands[0]
          : new CompositeCommand({ commands, label: 'Move in hierarchy' }),
        [dragId],
      );
      return true;
    },
    undo() {
      if (!history.canUndo) return;
      history.undo();
      bump();
    },
    redo() {
      if (!history.canRedo) return;
      history.redo();
      bump();
    },
  };
}
