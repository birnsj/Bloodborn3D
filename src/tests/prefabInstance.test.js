import { describe, expect, it } from 'vitest';
import {
  PREFAB_SCHEMA_VERSION,
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../prefabs/PrefabDefinition.js';
import {
  applyInstanceEdit,
  createPrefabInstance,
  effectivePrefabDefinition,
  isPrefabInstance,
  listOverrides,
  prefabInstanceForDisk,
  resetOverride,
  resolvePrefabInstance,
  setOverride,
  validatePrefabInstance,
} from '../prefabs/prefabInstance.js';
import {
  PISTOL_PREFAB_ID,
  WEAPON_PREFAB_ID,
  createDefaultWeaponBlock,
  normalizeWeaponBlock,
} from '../prefabs/weaponPrefab.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { World } from '../core/World.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';

function standalone(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_parent',
    name: 'Parent',
    actors: [
      {
        id: 'tpl_root',
        name: 'Root',
        parentId: null,
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
        components: [],
      },
    ],
    rootTemplateIds: ['tpl_root'],
    ...partial,
  });
}

describe('prefab schema 2', () => {
  it('migrates schema 1 files to the current schema and keeps standalone prefabs without a parent', () => {
    const def = normalizePrefabDefinition({
      schemaVersion: 1,
      id: 'prefab_old',
      name: 'Old',
      actors: [],
    });
    expect(def.schemaVersion).toBe(PREFAB_SCHEMA_VERSION);
    expect(def.parentId).toBeNull();
    expect(def.overrides).toEqual({});
    expect(def.weapon).toBeUndefined();
  });

  it('refuses a too-new schemaVersion', () => {
    expect(normalizePrefabDefinition({
      schemaVersion: 99,
      id: 'prefab_future',
      actors: [],
    })).toBeNull();
  });

  it('normalizes a weapon block onto a standalone prefab', () => {
    const def = normalizePrefabDefinition({
      id: WEAPON_PREFAB_ID,
      name: 'Weapon',
      weapon: { range: 200, npcForce: 0.68 },
    });
    expect(def.weapon.fireMode).toBe('semi');
    expect(def.weapon.range).toBe(200);
    expect(def.weapon.npcForce).toBe(0.68);
    expect(def.weapon.hitDecalMaterialId).toBe('mat_hitdecal_bullet_01');
    expect(def.weapon.magazineSize).toBe(0);
  });
});

describe('prefab parent/child inheritance', () => {
  it('resolves a child onto the parent actor list and weapon values', () => {
    const parent = standalone({
      id: WEAPON_PREFAB_ID,
      name: 'Weapon',
      weapon: createDefaultWeaponBlock(),
    });
    const child = createPrefabInstance(parent, { id: PISTOL_PREFAB_ID, name: 'Pistol' });
    expect(isPrefabInstance(child)).toBe(true);
    const { definition, diagnostics } = resolvePrefabInstance(child, parent);
    expect(diagnostics).toEqual([]);
    expect(definition.id).toBe(PISTOL_PREFAB_ID);
    expect(definition.actors).toHaveLength(1);
    expect(definition.weapon.range).toBe(200);
    expect(definition.parentId).toBe(WEAPON_PREFAB_ID);
  });

  it('keeps sparse weapon overrides and writes only differences to disk', () => {
    const parent = standalone({
      id: WEAPON_PREFAB_ID,
      name: 'Weapon',
      weapon: createDefaultWeaponBlock(),
    });
    let child = createPrefabInstance(parent, { id: PISTOL_PREFAB_ID, name: 'Pistol' });
    child = setOverride(child, 'weapon.range', 250, parent);
    expect(listOverrides(child, parent).map((row) => row.key)).toEqual(['weapon.range']);
    const disk = prefabInstanceForDisk(child);
    expect(disk.actors).toEqual([]);
    expect(disk.overrides['weapon.range']).toBe(250);
    const resolved = resolvePrefabInstance(child, parent).definition;
    expect(resolved.weapon.range).toBe(250);
    expect(resolved.weapon.npcForce).toBe(0.68);
    child = resetOverride(child, 'weapon.range');
    expect(child.overrides).toEqual({});
  });

  it('turns an effective edit back into overrides', () => {
    const parent = standalone({
      id: WEAPON_PREFAB_ID,
      weapon: createDefaultWeaponBlock(),
    });
    const child = createPrefabInstance(parent, { id: PISTOL_PREFAB_ID, name: 'Pistol' });
    const prev = resolvePrefabInstance(child, parent).definition;
    const next = {
      ...prev,
      weapon: { ...prev.weapon, npcForce: 0.9 },
    };
    const edited = applyInstanceEdit(prev, next, parent);
    expect(edited.overrides['weapon.npcForce']).toBe(0.9);
  });

  it('rejects chains, self parents, and missing parents without blocking load', () => {
    const parent = standalone({ id: WEAPON_PREFAB_ID, weapon: createDefaultWeaponBlock() });
    const child = createPrefabInstance(parent, { id: PISTOL_PREFAB_ID, name: 'Pistol' });
    const grandchild = normalizePrefabDefinition({
      id: 'prefab_chain',
      parentId: PISTOL_PREFAB_ID,
      overrides: {},
    });
    expect(validatePrefabInstance(grandchild, (id) => (id === PISTOL_PREFAB_ID ? child : null)).ok)
      .toBe(false);
    expect(validatePrefabInstance({ ...child, parentId: child.id }, () => child).ok).toBe(false);
    const missing = resolvePrefabInstance(child, null);
    expect(missing.diagnostics[0].code).toBe('MISSING_PARENT');
  });

  it('instantiates a child through its parent actors', () => {
    const parent = standalone({ id: 'prefab_parent' });
    const child = createPrefabInstance(parent, { id: 'prefab_child', name: 'Child' });
    const world = new World({ name: 'P', schemaVersion: 2 });
    const placed = instantiatePrefab(child, world, {
      getDefinition: (id) => (id === parent.id ? parent : null),
    });
    expect(placed.actors.length).toBe(1);
    expect(effectivePrefabDefinition(child, (id) => (id === parent.id ? parent : null)).actors)
      .toHaveLength(1);
  });

  it('duplicates keep parentId and overrides', () => {
    const parent = standalone({ id: WEAPON_PREFAB_ID, weapon: createDefaultWeaponBlock() });
    const child = setOverride(
      createPrefabInstance(parent, { id: PISTOL_PREFAB_ID, name: 'Pistol' }),
      'weapon.damage',
      10,
      parent,
    );
    const dup = prefabDefinitionForDuplicate(child);
    expect(dup.parentId).toBe(WEAPON_PREFAB_ID);
    expect(dup.overrides['weapon.damage']).toBe(10);
  });

  it('tracks prefab parentId as a hard reference', () => {
    const refs = extractAssetReferences({
      id: PISTOL_PREFAB_ID,
      parentId: WEAPON_PREFAB_ID,
      weapon: normalizeWeaponBlock({ fireSoundId: 'aud_fire', hitDecalMaterialId: 'mat_hitdecal_bullet_01' }),
    }, { ownerId: PISTOL_PREFAB_ID, ownerKind: 'prefab' });
    expect(refs.map((r) => `${r.key}:${r.targetId}`).sort()).toEqual([
      'fireSoundId:aud_fire',
      'hitDecalMaterialId:mat_hitdecal_bullet_01',
      'parentId:prefab_weapon',
    ]);
  });
});
