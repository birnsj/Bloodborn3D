import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PREFAB_SCHEMA_VERSION,
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../prefabs/PrefabDefinition.js';
import {
  applyInstanceEdit,
  createPrefabInstance,
  prefabInstanceForDisk,
  resetOverride,
  resolvePrefabInstance,
  setOverride,
} from '../prefabs/prefabInstance.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import {
  DEFAULT_PLAYER_CONTROLLER_ASSET_ID,
  PLAYER_PREFAB_ID,
  createDefaultPlayerBlock,
  normalizePlayerBlock,
} from '../prefabs/playerPrefab.js';
import { PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { classifyContentScope } from '../assets/projectEngineContent.js';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
} from '../../vite-plugins/assetFileApi.js';
import {
  createPrefabAsset,
  updatePrefabAsset,
} from '../../vite-plugins/assetResourceOps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CELL_PREFAB_PATH = path.join(
  ROOT,
  'public/assets/Project Content/Prefabs/prefab_e16f8cfa-6020-4b4c-a36c-2976f113f56d.json',
);

function standalone(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_player_parent',
    name: 'Player Parent',
    actors: [],
    ...partial,
  });
}

describe('prefab Player block', () => {
  it('uses the designer defaults and keeps Player off prefabs that never had it', () => {
    expect(createDefaultPlayerBlock()).toEqual({
      controllerAssetId: DEFAULT_PLAYER_CONTROLLER_ASSET_ID,
      characterId: '',
      startingWeaponPrefabId: PISTOL_PREFAB_ID,
      weaponAttach: {
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
      },
    });
    const plain = normalizePrefabDefinition({
      schemaVersion: 1,
      id: 'prefab_old',
      name: 'Old',
      actors: [],
    });
    expect(plain.schemaVersion).toBe(PREFAB_SCHEMA_VERSION);
    expect(plain.player).toBeUndefined();
    expect(plain).not.toHaveProperty('moveSpeed');
    expect(plain).not.toHaveProperty('cameraFov');
  });

  it('normalizes ids and attachment transforms without copying controller or character fields', () => {
    const player = normalizePlayerBlock({
      controllerAssetId: '  controller_thirdPerson  ',
      characterId: ' char_hero ',
      startingWeaponPrefabId: PISTOL_PREFAB_ID,
      weaponAttach: {
        position: { x: '4', y: null, z: 2 },
        rotation: { x: 0, y: 90, z: 'nope' },
        scale: { x: 2 },
      },
      moveSpeed: 8,
      cameraFov: 75,
      meshAssetId: 'mesh_body',
    });
    expect(player).toEqual({
      controllerAssetId: 'controller_thirdPerson',
      characterId: 'char_hero',
      startingWeaponPrefabId: PISTOL_PREFAB_ID,
      weaponAttach: {
        position: { x: 4, y: 0, z: 2 },
        rotation: { x: 0, y: 90, z: 0 },
        scale: { x: 2, y: 1, z: 1 },
      },
    });
    expect(normalizePlayerBlock(null)).toBeNull();
    expect(normalizePlayerBlock([])).toBeNull();
  });

  it('ships Engine Content Player with Health, controller, and Pistol, and keeps other prefabs without Player', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
    const entry = registry.assets.find((asset) => asset.id === PLAYER_PREFAB_ID);
    expect(entry?.folder).toBe('Engine Content/Prefabs');
    expect(classifyContentScope(entry)).toBe('engine');

    const player = normalizePrefabDefinition(JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets', entry.path),
      'utf8',
    )));
    expect(player.parentId).toBeNull();
    expect(player.health).toEqual(createDefaultHealthBlock());
    expect(player.player).toEqual(createDefaultPlayerBlock());
    expect(player.weapon).toBeUndefined();

    const refs = extractAssetReferences(player, { ownerId: PLAYER_PREFAB_ID, ownerKind: 'prefab' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`).sort()).toEqual([
      `controllerAssetId:${DEFAULT_PLAYER_CONTROLLER_ASSET_ID}`,
      `startingWeaponPrefabId:${PISTOL_PREFAB_ID}`,
    ]);
    for (const id of refs.map((ref) => ref.targetId)) {
      expect(classifyContentScope(registry.assets.find((asset) => asset.id === id))).toBe('engine');
    }

    const weapon = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'),
      'utf8',
    ));
    const pistol = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json'),
      'utf8',
    ));
    const cell = JSON.parse(fs.readFileSync(CELL_PREFAB_PATH, 'utf8'));
    expect(weapon.player).toBeUndefined();
    expect(pistol.player).toBeUndefined();
    expect(cell.player).toBeUndefined();
    expect(normalizePrefabDefinition(weapon).player).toBeUndefined();
    expect(normalizePrefabDefinition(pistol).parentId).toBe(WEAPON_PREFAB_ID);
  });

  it('inherits parent Player, stores sparse overrides, and resets one attachment axis', () => {
    const parent = standalone({
      health: createDefaultHealthBlock(),
      player: createDefaultPlayerBlock(),
    });
    let child = createPrefabInstance(parent, { id: 'prefab_player_child', name: 'Child' });
    const inherited = resolvePrefabInstance(child, parent).definition;
    expect(inherited.player).toEqual(createDefaultPlayerBlock());
    expect(inherited.health).toEqual(createDefaultHealthBlock());

    child = setOverride(child, 'player.characterId', 'char_hero', parent);
    child = setOverride(child, 'player.weaponAttach.position.x', 12, parent);
    child = setOverride(child, 'health.startingHealth', 40, parent);
    expect(child.overrides).toEqual({
      'player.characterId': 'char_hero',
      'player.weaponAttach.position.x': 12,
      'health.startingHealth': 40,
    });
    const disk = prefabInstanceForDisk(child);
    expect(disk.player).toBeUndefined();
    expect(disk.health).toBeUndefined();
    expect(disk.overrides['player.weaponAttach.position.x']).toBe(12);

    const resolved = resolvePrefabInstance(child, parent).definition;
    expect(resolved.player.characterId).toBe('char_hero');
    expect(resolved.player.weaponAttach.position).toEqual({ x: 12, y: 0, z: 0 });
    expect(resolved.player.controllerAssetId).toBe(DEFAULT_PLAYER_CONTROLLER_ASSET_ID);
    expect(resolved.health.startingHealth).toBe(40);

    child = resetOverride(child, 'player.weaponAttach.position.x');
    expect(child.overrides).toEqual({
      'player.characterId': 'char_hero',
      'health.startingHealth': 40,
    });
    expect(resolvePrefabInstance(child, parent).definition.player.weaponAttach.position.x).toBe(0);
  });

  it('turns an effective Player edit back into overrides and tracks override asset ids', () => {
    const parent = standalone({ player: createDefaultPlayerBlock() });
    const child = createPrefabInstance(parent, { id: 'prefab_player_child', name: 'Child' });
    const prev = resolvePrefabInstance(child, parent).definition;
    const next = {
      ...prev,
      player: {
        ...prev.player,
        startingWeaponPrefabId: WEAPON_PREFAB_ID,
        weaponAttach: {
          ...prev.player.weaponAttach,
          rotation: { ...prev.player.weaponAttach.rotation, y: 45 },
        },
      },
    };
    const edited = applyInstanceEdit(prev, next, parent);
    expect(edited.overrides['player.startingWeaponPrefabId']).toBe(WEAPON_PREFAB_ID);
    expect(edited.overrides['player.weaponAttach.rotation.y']).toBe(45);
    expect(edited.overrides['player.controllerAssetId']).toBeUndefined();

    const refs = extractAssetReferences(prefabInstanceForDisk({
      ...edited,
      id: 'prefab_player_child',
      parentId: parent.id,
    }), { ownerId: 'prefab_player_child', ownerKind: 'prefab' });
    expect(refs.map((ref) => `${ref.key}:${ref.targetId}`).sort()).toEqual([
      'parentId:prefab_player_parent',
      `player.startingWeaponPrefabId:${WEAPON_PREFAB_ID}`,
    ]);
  });

  it('duplicates a standalone Player block', () => {
    const def = standalone({
      health: createDefaultHealthBlock({ startingHealth: 80 }),
      player: createDefaultPlayerBlock({ characterId: 'char_hero' }),
    });
    const dup = prefabDefinitionForDuplicate(def);
    expect(dup.health.startingHealth).toBe(80);
    expect(dup.player.characterId).toBe('char_hero');
    expect(dup.player.startingWeaponPrefabId).toBe(PISTOL_PREFAB_ID);
  });
});

describe('prefab Player save and load', () => {
  let dir = null;

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fsp.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  async function freshRoot() {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bb-prefab-player-'));
    __testSetAssetRoots(dir);
    await fsp.mkdir(path.join(dir, 'Project Content', 'Prefabs'), { recursive: true });
    await fsp.writeFile(
      path.join(dir, 'registry.json'),
      `${JSON.stringify({ schemaVersion: 1, folders: [], folderMeta: {}, assets: [] })}\n`,
    );
  }

  async function readDisk(id) {
    const registry = JSON.parse(await fsp.readFile(path.join(dir, 'registry.json'), 'utf8'));
    const asset = registry.assets.find((entry) => entry.id === id);
    return JSON.parse(await fsp.readFile(path.join(dir, asset.path), 'utf8'));
  }

  it('saves Player, reloads it, and removes it without adding Player to a plain prefab', async () => {
    await freshRoot();
    const created = await createPrefabAsset({
      id: 'prefab_player_plain',
      name: 'Plain',
      folder: 'Project Content/Prefabs',
      actors: [],
    });
    expect(created.definition.player).toBeUndefined();
    expect((await readDisk('prefab_player_plain')).player).toBeUndefined();

    const saved = await updatePrefabAsset('prefab_player_plain', {
      ...created.definition,
      health: createDefaultHealthBlock(),
      player: createDefaultPlayerBlock({
        characterId: 'char_hero',
        weaponAttach: {
          position: { x: 3, y: 1, z: 0 },
          rotation: { x: 0, y: 15, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        },
      }),
    });
    expect(saved.definition.player.characterId).toBe('char_hero');
    expect((await readDisk('prefab_player_plain')).player.weaponAttach.position.x).toBe(3);

    const reloaded = normalizePrefabDefinition(await readDisk('prefab_player_plain'));
    expect(reloaded.player.characterId).toBe('char_hero');
    expect(reloaded.health.startingHealth).toBe(100);

    const removed = await updatePrefabAsset('prefab_player_plain', {
      ...reloaded,
      player: null,
    });
    expect(removed.definition.player).toBeUndefined();
    expect((await readDisk('prefab_player_plain')).player).toBeUndefined();
    expect((await readDisk('prefab_player_plain')).health.startingHealth).toBe(100);
  });

  it('saves a Project Content child override and keeps the Engine-style parent unchanged', async () => {
    await freshRoot();
    const parent = await createPrefabAsset({
      id: PLAYER_PREFAB_ID,
      name: 'Player',
      folder: 'Project Content/Prefabs',
      actors: [],
      health: createDefaultHealthBlock(),
      player: createDefaultPlayerBlock(),
    });
    const child = createPrefabInstance(parent.definition, { id: 'prefab_player_child', name: 'Child' });
    const createdChild = await createPrefabAsset({
      ...child,
      folder: 'Project Content/Prefabs',
    });
    const overridden = setOverride(
      setOverride(createdChild.definition, 'player.controllerAssetId', 'controller_thirdPerson', parent.definition),
      'player.weaponAttach.scale.z',
      1.5,
      parent.definition,
    );
    const saved = await updatePrefabAsset(overridden.id, overridden);
    const disk = await readDisk('prefab_player_child');
    expect(disk.player).toBeUndefined();
    expect(disk.overrides['player.controllerAssetId']).toBe('controller_thirdPerson');
    expect(disk.overrides['player.weaponAttach.scale.z']).toBe(1.5);
    const resolved = resolvePrefabInstance(saved.definition, parent.definition).definition;
    expect(resolved.player.controllerAssetId).toBe('controller_thirdPerson');
    expect(resolved.player.startingWeaponPrefabId).toBe(PISTOL_PREFAB_ID);
    expect(resolved.player.weaponAttach.scale.z).toBe(1.5);
    expect((await readDisk(PLAYER_PREFAB_ID)).player.controllerAssetId).toBe(DEFAULT_PLAYER_CONTROLLER_ASSET_ID);
  });
});
