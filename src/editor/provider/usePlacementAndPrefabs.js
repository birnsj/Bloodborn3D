// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
import { useCallback } from 'react';
import { snapToGrid } from '../../core/units.js';
import { AddActorsCommand, ReplaceActorsCommand, SetEnvironmentPropertiesCommand, SetPrefabOverridesCommand } from '../history/commands.js';
import { environmentAuthorableSnapshot } from '../../components/EnvironmentComponent.js';
import { findSkyboxActor, skyboxPlacementAction } from '../../rules/skyboxActorRule.js';
import { buildSkyboxActorPlacement } from '../skyboxActorPlacement.js';
import { stampAuthoringLayer, assignAuthoringLayer, getActiveAuthoringLayerId } from '../authoringLayerStamp.js';
import { createStaticMeshActor } from '../meshFactory.js';
import { createLightActor } from '../lightFactory.js';
import { createEnvironmentActor, parentPlanarReflectorToTarget } from '../environmentFactory.js';
import { createParticleEmitterActor } from '../particleEmitterFactory.js';
import { createNpcCharacterActor } from '../npcCharacterFactory.js';
import { createPrimitiveMeshActor } from '../primitiveMeshFactory.js';
import { createPlayerSpawnActor } from '../spawnFactory.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { createPrefabFromActors, instantiatePrefab, syncPrefabInstances, unpackPrefabInstance, getInstanceActors, findInstanceRoot, clearOverride, recordActorPrefabOverride, getOverrides as getPrefabOverrides } from '../../prefabs/prefabOps.js';
import { Actor } from '../../core/Actor.js';
import { createComponentFromJSON } from '../../components/componentRegistry.js';

export function usePlacementAndPrefabs({
  assetRegistry,
  bump,
  executeCommand,
  getPrefabDefinition,
  getPrefabDefinitionSync,
  gridRef,
  gridSnapRef,
  mode,
  notify,
  rejectIfActiveLayerLocked,
  savePrefabDefinition,
  selectedRef,
  world,
  /** When set, place helpers prefer `worldRef.current` (and optional `options.world`) over the render-time `world`. */
  worldRef = null,
  // False inside a sky scene editor, which may not hold a Skybox actor.
  allowSkyboxActor = true,
  // Used when a Skybox asset is dropped into a sky scene: set World Settings sky instead of an actor.
  updateWorldScene = null,
}) {
const resolvePlaceWorld = (options = {}) => options.world || worldRef?.current || world;

const placeMeshAsset = useCallback((asset, position, options = {}) => {
    const placeWorld = resolvePlaceWorld(options);
    if (!placeWorld || mode === 'play' || !asset?.id) return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    // Prefer live registry meta so Asset Viewer pivot Apply is inherited even if
    // the caller still holds a stale asset object from before the meta patch.
    const live = findAsset(assetRegistry, asset.id);
    const metaOffset = live?.meta?.defaultContentOffset ?? asset?.meta?.defaultContentOffset;
    const actor = createStaticMeshActor({
      assetId: asset.id,
      name: asset.name || live?.name || 'Static Mesh',
      position: position || { x: 0, y: 50, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? false,
      collidable: options.collidable,
      collisionType: options.collisionType,
      contentOffset: options.contentOffset ?? metaOffset ?? null,
    });
    stampAuthoringLayer(actor, placeWorld);
    executeCommand(
      new AddActorsCommand({
        world: placeWorld,
        actorsJson: [actor.toJSON()],
        label: 'Place mesh',
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, worldRef, mode, executeCommand, assetRegistry, rejectIfActiveLayerLocked]);

  const placeLight = useCallback((lightType = 'point', position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const actor = createLightActor({
      lightType,
      position: position || { x: 0, y: 200, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? snap,
    });
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: `Place ${lightType} light`,
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand]);

  /**
   * One Skybox actor per level (src/rules/skyboxActorRule.js). A create or drop with no asset
   * is refused when one exists. A Skybox asset on an existing actor replaces its asset (undoable).
   * Otherwise the actor goes into the Environment folder in one undoable command.
   */
  const placeSkyboxActor = useCallback((position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const assetId = options.skyboxAssetId || null;
    const action = skyboxPlacementAction(world, assetId);
    if (action === 'refuse') {
      notify?.('A Skybox actor already exists in this level. Drop a Skybox asset on it to change the sky.', { dialog: false });
      return null;
    }
    if (action === 'unchanged') return findSkyboxActor(world);
    if (action === 'replace') {
      const existing = findSkyboxActor(world);
      const before = environmentAuthorableSnapshot(existing.getComponent('Environment'));
      executeCommand(
        new SetEnvironmentPropertiesCommand({
          world,
          actorId: existing.id,
          before,
          after: { ...before, skyboxAssetId: assetId },
          label: 'Set Skybox asset',
        }),
        { selectIds: [existing.id] },
      );
      return existing;
    }
    const { folder, actor } = buildSkyboxActorPlacement(world, {
      position: position || { x: 0, y: 0, z: 0 },
      gridSize: gridRef.current,
      gridSnap: options.gridSnap ?? gridSnapRef.current,
      skyboxAssetId: assetId,
    });
    stampAuthoringLayer(actor, world);
    if (folder) stampAuthoringLayer(folder, world);
    const actorsJson = [folder, actor].filter(Boolean).map((a) => a.toJSON());
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson,
        label: 'Place Skybox',
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand, notify, rejectIfActiveLayerLocked, gridRef, gridSnapRef]);

  const placeParticleEmitter = useCallback((position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const actor = createParticleEmitterActor({
      name: options.name || 'Particle Emitter',
      particleAssetId: options.particleAssetId || null,
      position: position || { x: 0, y: 0, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? snap,
    });
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place Particle Emitter',
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand, rejectIfActiveLayerLocked, gridRef, gridSnapRef]);

  const placeNpcCharacter = useCallback((position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const actor = createNpcCharacterActor({
      name: options.name || 'NPC Character',
      characterId: options.characterId || null,
      animationId: options.animationId || null,
      loop: options.loop !== false,
      position: position || { x: 0, y: 0, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? snap,
    });
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place NPC Character',
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand, rejectIfActiveLayerLocked, gridRef, gridSnapRef]);

  const placeEnvironment = useCallback((envType = 'water2', position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    if (envType === 'skybox') {
      if (!allowSkyboxActor) {
        // Sky scenes refuse nested Skybox actors (would recurse as a backdrop). A drop still
        // applies the asset as this scene's World Settings sky so the nest viewport shows it.
        const assetId = options.skyboxAssetId || null;
        if (!assetId) {
          notify?.('Pick a Skybox asset to set this sky scene\'s sky.', { dialog: false });
          return null;
        }
        if (typeof updateWorldScene !== 'function') {
          notify?.('A sky scene cannot hold a Skybox actor.', { dialog: false });
          return null;
        }
        updateWorldScene({ skyboxAssetId: assetId }, { label: 'Set sky scene sky' });
        notify?.(`Sky scene sky set to ${assetId}`, { dialog: false });
        return null;
      }
      return placeSkyboxActor(position, options);
    }
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const actor = createEnvironmentActor({
      envType,
      position: position || { x: 0, y: 0, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? snap,
      targetActorId: options.targetActorId,
      mapId: options.mapId,
      ...(options.surfaceId ? { surfaceId: options.surfaceId } : {}),
      ...(options.envFields || {}),
    });
    parentPlanarReflectorToTarget(actor, world);
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: `Place ${envType}`,
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand, placeSkyboxActor, allowSkyboxActor, notify, updateWorldScene]);

  const placePrimitiveMesh = useCallback((primitive = 'box', position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    let actor;
    try {
      actor = createPrimitiveMeshActor({
        primitive,
        position: position || { x: 0, y: 0, z: 0 },
        rotation: options.rotation,
        gridSize: g,
        snapY: options.snapY ?? snap,
        materialId: options.materialId,
      });
    } catch (err) {
      console.warn('[BloodBound] place primitive failed', err);
      return null;
    }
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: `Place ${primitive}`,
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand]);

  const placePlayerSpawn = useCallback((position, options = {}) => {
    if (!world || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const actor = createPlayerSpawnActor({
      position: position || { x: 0, y: 0, z: 0 },
      rotation: options.rotation,
      gridSize: g,
      snapY: options.snapY ?? false,
    });
    stampAuthoringLayer(actor, world);
    executeCommand(
      new AddActorsCommand({
        world,
        actorsJson: [actor.toJSON()],
        label: 'Place player spawn',
      }),
      { selectIds: [actor.id] },
    );
    return actor;
  }, [world, mode, executeCommand]);

  const createPrefabFromSelection = useCallback(async (name = 'Prefab') => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) {
      notify('Select actors or a cell to create a prefab');
      return null;
    }
    const result = createPrefabFromActors(world, selectedRef.current, {
      name,
      getDefinition: (id) => getPrefabDefinitionSync(id),
    });
    if (!result.ok) {
      notify(result.error || 'Prefab create failed');
      return null;
    }
    try {
      const saved = await savePrefabDefinition(result.definition);
      notify(`Created prefab ${saved.asset.name}`);
      return saved;
    } catch (err) {
      notify(err.message);
      return null;
    }
  }, [world, mode, savePrefabDefinition, getPrefabDefinitionSync, notify]);

  const placePrefabAsset = useCallback(async (assetOrId, position, options = {}) => {
    const placeWorld = resolvePlaceWorld(options);
    if (!placeWorld || mode === 'play') return null;
    if (rejectIfActiveLayerLocked('place')) return null;
    const id = typeof assetOrId === 'string' ? assetOrId : assetOrId?.id;
    if (!id) return null;
    let definition = getPrefabDefinitionSync(id);
    if (!definition) {
      definition = await getPrefabDefinition(id);
    }
    if (!definition) {
      notify(`Prefab not found: ${id}`);
      return null;
    }
    const snap = options.gridSnap ?? gridSnapRef.current;
    const g = snap ? (options.gridSize ?? gridRef.current) : 1;
    const raw = {
      x: position?.x ?? 0,
      y: position?.y ?? 0,
      z: position?.z ?? 0,
    };
    const pos = {
      x: snap ? snapToGrid(raw.x, g) : raw.x,
      // Preserve surface elevation unless caller asks to snap Y.
      y: (options.snapY && snap) ? snapToGrid(raw.y, g) : raw.y,
      z: snap ? snapToGrid(raw.z, g) : raw.z,
    };
    if (definition.parentId && !getPrefabDefinitionSync(definition.parentId)) {
      await getPrefabDefinition(definition.parentId);
    }
    const placed = instantiatePrefab(definition, placeWorld, {
      position: pos,
      getDefinition: (id) => getPrefabDefinitionSync(id),
    });
    // Prefabs must not depend on map-specific layer IDs — assign active layer on place.
    const activeLayer = getActiveAuthoringLayerId(placeWorld);
    assignAuthoringLayer(placed.actors, activeLayer);
    // instantiate already added actors — capture JSON then remove so command owns add
    const actorsJson = placed.actors.map((a) => a.toJSON());
    for (const a of placed.actors) {
      placeWorld.removeActor(a.id);
    }
    executeCommand(
      new AddActorsCommand({
        world: placeWorld,
        actorsJson,
        label: `Place prefab ${definition.name}`,
      }),
      { selectIds: placed.rootActorIds },
    );
    return placed;
  }, [world, worldRef, mode, executeCommand, getPrefabDefinition, getPrefabDefinitionSync, notify, rejectIfActiveLayerLocked]);

  const applyPrefabSourceUpdate = useCallback(async (prefabId) => {
    if (!world || mode === 'play' || !prefabId) return;
    let definition = getPrefabDefinitionSync(prefabId);
    if (!definition) definition = await getPrefabDefinition(prefabId);
    if (!definition) {
      notify(`Prefab not found: ${prefabId}`);
      return;
    }
    // Ensure nested sources are loaded so parent sync can re-apply nested updates.
    if (definition.parentId && !getPrefabDefinitionSync(definition.parentId)) {
      await getPrefabDefinition(definition.parentId);
    }
    for (const nestedId of definition.nestedPrefabIds || []) {
      if (!getPrefabDefinitionSync(nestedId)) {
        await getPrefabDefinition(nestedId);
      }
    }
    const beforeJson = world.actors.map((a) => a.toJSON());
    syncPrefabInstances(world, definition, {
      getDefinition: (id) => getPrefabDefinitionSync(id),
    });
    const afterJson = world.actors.map((a) => a.toJSON());
    // Revert to before so history command owns the mutation
    world.clear();
    for (const data of beforeJson) {
      world.addActor(Actor.fromJSON(data, createComponentFromJSON));
    }
    executeCommand(
      new ReplaceActorsCommand({
        world,
        beforeJson,
        afterJson,
        label: `Sync prefab ${definition.name}`,
      }),
      { resync: true },
    );
  }, [world, mode, executeCommand, getPrefabDefinition, getPrefabDefinitionSync, notify]);

  const updatePrefabAssetFromSelection = useCallback(async () => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return null;
    const actor = world.getActor(selectedRef.current[selectedRef.current.length - 1]);
    const prefabId = actor?.prefab?.prefabId || actor?.prefab?.ownerPrefabId;
    if (!prefabId) {
      notify('Selection is not a prefab instance');
      return null;
    }
    const root = findInstanceRoot(world, actor.prefab.instanceId)
      || findInstanceRoot(world, actor.prefab.ownerInstanceId);
    const instanceId = root?.prefab?.instanceId || actor.prefab.instanceId;
    const members = getInstanceActors(world, instanceId);
    const ids = members.length ? members.map((m) => m.id) : selectedRef.current;
    const existing = getPrefabDefinitionSync(prefabId);
    const result = createPrefabFromActors(world, ids, {
      id: prefabId,
      name: existing?.name || actor.name || 'Prefab',
      getDefinition: (id) => getPrefabDefinitionSync(id),
    });
    if (!result.ok) {
      notify(result.error || 'Update prefab failed');
      return null;
    }
    try {
      const saved = await savePrefabDefinition(result.definition);
      // Propagate to other instances
      await applyPrefabSourceUpdate(prefabId);
      notify(`Updated prefab ${saved.asset.name}`);
      return saved;
    } catch (err) {
      notify(err.message);
      return null;
    }
  }, [
    world,
    mode,
    savePrefabDefinition,
    getPrefabDefinitionSync,
    applyPrefabSourceUpdate,
    notify,
  ]);

  const unpackSelectedPrefab = useCallback(() => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return;
    const actor = world.getActor(selectedRef.current[selectedRef.current.length - 1]);
    const instanceId = actor?.prefab?.instanceId;
    if (!instanceId) {
      notify('Selection is not a prefab instance');
      return;
    }
    const beforeJson = getInstanceActors(world, instanceId).map((a) => a.toJSON());
    unpackPrefabInstance(world, instanceId);
    const afterJson = beforeJson.map((a) => {
      const live = world.getActor(a.id);
      return live ? live.toJSON() : a;
    });
    // Revert prefab fields for command
    for (const data of beforeJson) {
      const live = world.getActor(data.id);
      if (live) live.prefab = data.prefab ? structuredClone(data.prefab) : null;
    }
    executeCommand(
      new ReplaceActorsCommand({
        world,
        beforeJson,
        afterJson,
        label: 'Unpack prefab',
      }),
      { resync: true },
    );
  }, [world, mode, executeCommand, notify]);

  const recordSelectedPrefabOverride = useCallback(async () => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return;
    const actor = world.getActor(selectedRef.current[selectedRef.current.length - 1]);
    if (!actor?.prefab?.templateId || !actor.prefab.instanceId) return;
    const root = findInstanceRoot(world, actor.prefab.instanceId);
    if (!root) return;
    const before = getPrefabOverrides(root);
    const result = await recordActorPrefabOverride(world, actor, null, {
      getDefinitionSync: getPrefabDefinitionSync,
      getDefinition: getPrefabDefinition,
    });
    if (!result?.ok) {
      notify(result?.error || 'Prefab source not available');
      return;
    }
    const after = getPrefabOverrides(root);
    root.prefab.overrides = before;
    executeCommand(
      new SetPrefabOverridesCommand({
        world,
        actorId: root.id,
        before,
        after,
        label: 'Record prefab override',
      }),
      { resync: false },
    );
    bump();
  }, [world, mode, executeCommand, getPrefabDefinitionSync, getPrefabDefinition, bump, notify]);

  const revertSelectedPrefabOverride = useCallback(async (path = null) => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return;
    const actor = world.getActor(selectedRef.current[selectedRef.current.length - 1]);
    if (!actor?.prefab) return;
    const root = findInstanceRoot(world, actor.prefab.instanceId);
    if (!root) return;
    const before = getPrefabOverrides(root);
    clearOverride(root, actor.prefab.templateId, path);
    const after = getPrefabOverrides(root);
    root.prefab.overrides = before;
    executeCommand(
      new SetPrefabOverridesCommand({
        world,
        actorId: root.id,
        before,
        after,
        label: 'Revert prefab override',
      }),
      { resync: false },
    );
    // Re-apply source for this actor property by syncing instance
    const prefabId = actor.prefab.prefabId;
    await applyPrefabSourceUpdate(prefabId);
  }, [world, mode, executeCommand, applyPrefabSourceUpdate]);

  return {
    applyPrefabSourceUpdate,
    createPrefabFromSelection,
    placeEnvironment,
    placeLight,
    placeMeshAsset,
    placeParticleEmitter,
    placeNpcCharacter,
    placePlayerSpawn,
    placePrefabAsset,
    placePrimitiveMesh,
    recordSelectedPrefabOverride,
    revertSelectedPrefabOverride,
    unpackSelectedPrefab,
    updatePrefabAssetFromSelection,
  };
}
