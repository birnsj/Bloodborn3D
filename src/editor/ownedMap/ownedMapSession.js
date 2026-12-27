/**
 * Isolated editor map: World + HistoryStack + selection. Sky Works and Characters
 * each hold one of these so the Level editor stays on the open game map.
 */
import { World } from '../../core/World.js';
import { createId } from '../../core/ids.js';
import { HistoryStack } from '../history/HistoryStack.js';
import { AddActorsCommand, RemoveActorsCommand, RenameActorCommand, SetTransformsCommand } from '../history/commands.js';
import { createStaticMeshActor } from '../meshFactory.js';
import { createParticleEmitterActor } from '../particleEmitterFactory.js';
import { instantiatePrefab } from '../../prefabs/prefabOps.js';
import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { serializeLevel } from '../../serialization/LevelSerializer.js';
import { findSkyboxActor } from '../../rules/skyboxActorRule.js';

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
        dirty: fingerprint(world) !== savedFingerprint,
        canUndo: history.canUndo,
        canRedo: history.canRedo,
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
    loadActors(actorJson, name) {
      world = deserializeLevel({
        schemaVersion: 2,
        name: name || 'Untitled Map',
        actors: Array.isArray(actorJson) ? actorJson : [],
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
      execute(new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place mesh',
      }), [actor.id]);
      return actor;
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
    duplicateSelected() {
      const copies = [];
      for (const id of selectedActorIds) {
        const actor = world.getActor(id);
        if (!actor) continue;
        const json = structuredClone(actor.toJSON());
        json.id = createId('actor');
        json.name = `${actor.name || 'Actor'} Copy`;
        json.transform.position = {
          x: (json.transform.position?.x || 0) + 25,
          y: json.transform.position?.y || 0,
          z: json.transform.position?.z || 0,
        };
        copies.push(json);
      }
      if (!copies.length) return;
      execute(new AddActorsCommand({ world, actorsJson: copies, label: 'Duplicate' }), copies.map((c) => c.id));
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
