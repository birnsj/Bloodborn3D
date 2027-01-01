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
import {
  createDefaultHealthBlock,
  createDisabledHealthBlock,
  normalizeHealthBlock,
  persistedHealthBlock,
} from '../prefabs/healthPrefab.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { World } from '../core/World.js';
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
const ENEMY_PREFAB_PATH = path.join(
  ROOT,
  'public/assets/Project Content/Prefabs/prefab_a26e649f-4535-4e41-af22-814527ae38f7.json',
);
const ENGINE_ENEMY_PREFAB_PATH = path.join(
  ROOT,
  'public/assets/Engine Content/Prefabs/prefab_enemy.json',
);
const PLAYER_PREFAB_PATH = path.join(
  ROOT,
  'public/assets/Engine Content/Prefabs/prefab_player.json',
);

function standalone(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_health_parent',
    name: 'Health Parent',
    actors: [],
    ...partial,
  });
}

describe('prefab Health block', () => {
  it('defaults Health to 0 and keeps Health off prefabs that never had it', () => {
    expect(createDefaultHealthBlock()).toEqual({
      enabled: true,
      health: 0,
      invulnerable: false,
      regenerationEnabled: false,
      regenerationRate: 1,
      regenerationDelay: 5,
    });
    expect(createDisabledHealthBlock().enabled).toBe(false);
    expect(persistedHealthBlock(createDisabledHealthBlock())).toBeNull();
    const plain = normalizePrefabDefinition({
      schemaVersion: 1,
      id: 'prefab_old',
      name: 'Old',
      actors: [],
    });
    expect(plain.schemaVersion).toBe(PREFAB_SCHEMA_VERSION);
    expect(plain.health).toBeUndefined();
    expect(plain).not.toHaveProperty('currentHealth');
  });

  it('migrates Maximum Health and keeps invulnerability and regeneration', () => {
    const health = normalizeHealthBlock({
      maximumHealth: 40,
      startingHealth: 90,
      invulnerable: true,
      regenerationEnabled: true,
      regenerationRate: -2,
      regenerationDelay: 'nope',
      currentHealth: 12,
    });
    expect(health).toEqual({
      enabled: true,
      health: 40,
      invulnerable: true,
      regenerationEnabled: true,
      regenerationRate: 0,
      regenerationDelay: 5,
    });
    expect(health).not.toHaveProperty('currentHealth');
    expect(health).not.toHaveProperty('maximumHealth');
    expect(health).not.toHaveProperty('startingHealth');
    expect(normalizeHealthBlock(null)).toBeNull();
    expect(normalizeHealthBlock([])).toBeNull();
  });

  it('leaves shipped Weapon, Pistol, and Cell Prefab without Health', () => {
    const weapon = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'),
      'utf8',
    ));
    const pistol = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json'),
      'utf8',
    ));
    const cell = JSON.parse(fs.readFileSync(CELL_PREFAB_PATH, 'utf8'));
    expect(weapon.health).toBeUndefined();
    expect(pistol.health).toBeUndefined();
    expect(cell.health).toBeUndefined();
    expect(normalizePrefabDefinition(weapon).health).toBeUndefined();
    expect(normalizePrefabDefinition(pistol).health).toBeUndefined();
    expect(normalizePrefabDefinition(cell).health).toBeUndefined();
  });

  it('ships Player Health 100 and Project Enemy Health 50', () => {
    const player = normalizePrefabDefinition(JSON.parse(fs.readFileSync(PLAYER_PREFAB_PATH, 'utf8')));
    const engineEnemy = normalizePrefabDefinition(JSON.parse(fs.readFileSync(ENGINE_ENEMY_PREFAB_PATH, 'utf8')));
    const enemy = resolvePrefabInstance(
      JSON.parse(fs.readFileSync(ENEMY_PREFAB_PATH, 'utf8')),
      engineEnemy,
    ).definition;
    expect(player.health).toEqual(createDefaultHealthBlock({ health: 100 }));
    expect(engineEnemy.health).toEqual(createDefaultHealthBlock({ health: 100 }));
    expect(enemy.health).toEqual(createDefaultHealthBlock({ health: 50 }));
  });

  it('inherits parent Health, stores sparse overrides, and resets to the parent value', () => {
    const parent = standalone({ health: createDefaultHealthBlock({ health: 100 }) });
    let child = createPrefabInstance(parent, { id: 'prefab_health_child', name: 'Child' });
    const inherited = resolvePrefabInstance(child, parent).definition;
    expect(inherited.health).toEqual(createDefaultHealthBlock({ health: 100 }));
    child = setOverride(child, 'health.health', 25, parent);
    child = setOverride(child, 'health.invulnerable', true, parent);
    expect(child.overrides).toEqual({
      'health.health': 25,
      'health.invulnerable': true,
    });
    const disk = prefabInstanceForDisk(child);
    expect(disk.health).toBeUndefined();
    expect(disk.overrides['health.health']).toBe(25);
    const resolved = resolvePrefabInstance(child, parent).definition;
    expect(resolved.health.health).toBe(25);
    expect(resolved.health.invulnerable).toBe(true);
    child = resetOverride(child, 'health.health');
    expect(child.overrides).toEqual({ 'health.invulnerable': true });
    expect(resolvePrefabInstance(child, parent).definition.health.health).toBe(100);
  });

  it('lets a child override Enabled when the parent has no Health', () => {
    const parent = standalone();
    let child = createPrefabInstance(parent, { id: 'prefab_health_child', name: 'Child' });
    child = setOverride(child, 'health.enabled', true, parent);
    child = setOverride(child, 'health.health', 40, parent);
    const resolved = resolvePrefabInstance(child, parent).definition;
    expect(resolved.health.enabled).toBe(true);
    expect(resolved.health.health).toBe(40);
    expect(parent.health).toBeUndefined();
  });

  it('migrates a Maximum Health override and drops a Starting Health override', () => {
    const parent = standalone({
      health: { maximumHealth: 100, startingHealth: 100 },
    });
    const child = normalizePrefabDefinition({
      id: 'prefab_health_child',
      name: 'Child',
      parentId: parent.id,
      overrides: {
        'health.maximumHealth': 60,
        'health.startingHealth': 25,
      },
      actors: [],
    });
    expect(child.overrides).toEqual({ 'health.health': 60 });
    expect(resolvePrefabInstance(child, parent).definition.health.health).toBe(60);
  });

  it('turns an effective Health edit back into overrides', () => {
    const parent = standalone({ health: createDefaultHealthBlock({ health: 100 }) });
    const child = createPrefabInstance(parent, { id: 'prefab_health_child', name: 'Child' });
    const prev = resolvePrefabInstance(child, parent).definition;
    const next = {
      ...prev,
      health: { ...prev.health, regenerationRate: 4 },
    };
    const edited = applyInstanceEdit(prev, next, parent);
    expect(edited.overrides['health.regenerationRate']).toBe(4);
  });

  it('duplicates a standalone Health block and does not copy current health onto actors', () => {
    const def = standalone({
      health: createDefaultHealthBlock({ health: 80, invulnerable: true }),
    });
    const dup = prefabDefinitionForDuplicate(def);
    expect(dup.health.health).toBe(80);
    expect(dup.health.invulnerable).toBe(true);
    const world = new World({ name: 'P', schemaVersion: 2 });
    instantiatePrefab(def, world, { getDefinition: () => def });
    expect(JSON.stringify(world.actors || [])).not.toContain('"health":80');
    expect(JSON.stringify(world.actors || [])).not.toContain('currentHealth');
  });
});

describe('prefab Health save and load', () => {
  let dir = null;

  afterEach(async () => {
    __testResetAssetRoots();
    if (dir) {
      await fsp.rm(dir, { recursive: true, force: true });
      dir = null;
    }
  });

  async function freshRoot() {
    dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bb-prefab-health-'));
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

  it('saves Health, reloads it, and keeps disabled values without adding Health to a plain prefab', async () => {
    await freshRoot();
    const created = await createPrefabAsset({
      id: 'prefab_health_plain',
      name: 'Plain',
      folder: 'Project Content/Prefabs',
      actors: [],
    });
    expect(created.definition.health).toBeUndefined();
    expect((await readDisk('prefab_health_plain')).health).toBeUndefined();

    const saved = await updatePrefabAsset('prefab_health_plain', {
      ...created.definition,
      health: createDefaultHealthBlock({ health: 70 }),
    });
    expect(saved.definition.health.health).toBe(70);
    expect((await readDisk('prefab_health_plain')).health.health).toBe(70);

    const reloaded = normalizePrefabDefinition(await readDisk('prefab_health_plain'));
    expect(reloaded.health).toEqual(createDefaultHealthBlock({ health: 70 }));

    const disabled = await updatePrefabAsset('prefab_health_plain', {
      ...reloaded,
      health: { ...reloaded.health, enabled: false },
    });
    expect(disabled.definition.health).toMatchObject({ enabled: false, health: 70 });
    expect((await readDisk('prefab_health_plain')).health).toMatchObject({ enabled: false, health: 70 });
  });

  it('saves a child Health override and keeps the parent Health unchanged', async () => {
    await freshRoot();
    const parent = await createPrefabAsset({
      id: 'prefab_health_parent',
      name: 'Parent',
      folder: 'Project Content/Prefabs',
      actors: [],
      health: createDefaultHealthBlock({ health: 100 }),
    });
    const child = createPrefabInstance(parent.definition, { id: 'prefab_health_child', name: 'Child' });
    const createdChild = await createPrefabAsset({
      ...child,
      folder: 'Project Content/Prefabs',
    });
    const overridden = setOverride(createdChild.definition, 'health.health', 60, parent.definition);
    const saved = await updatePrefabAsset(overridden.id, overridden);
    const disk = await readDisk('prefab_health_child');
    expect(disk.health).toBeUndefined();
    expect(disk.overrides['health.health']).toBe(60);
    const resolved = resolvePrefabInstance(saved.definition, parent.definition).definition;
    expect(resolved.health.health).toBe(60);
    expect((await readDisk('prefab_health_parent')).health.health).toBe(100);
  });
});
