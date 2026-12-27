import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import {
  PISTOL_PREFAB_ID,
  WEAPON_PREFAB_ID,
  createDefaultWeaponBlock,
} from '../prefabs/weaponPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { classifyContentScope } from '../assets/projectEngineContent.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('engine weapon prefabs', () => {
  it('ships Weapon and Pistol in Engine Content with Play-matching defaults', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
    const weaponEntry = registry.assets.find((a) => a.id === WEAPON_PREFAB_ID);
    const pistolEntry = registry.assets.find((a) => a.id === PISTOL_PREFAB_ID);
    expect(weaponEntry?.folder).toBe('Engine Content/Prefabs/Weapons');
    expect(pistolEntry?.folder).toBe('Engine Content/Prefabs/Weapons');
    expect(classifyContentScope(weaponEntry)).toBe('engine');
    expect(classifyContentScope(pistolEntry)).toBe('engine');

    const weapon = normalizePrefabDefinition(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets', weaponEntry.path), 'utf8')));
    const pistol = normalizePrefabDefinition(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets', pistolEntry.path), 'utf8')));
    expect(weapon.parentId).toBeNull();
    expect(weapon.weapon).toMatchObject(createDefaultWeaponBlock());
    expect(pistol.parentId).toBe(WEAPON_PREFAB_ID);
    expect(pistol.overrides).toEqual({});
    const resolved = resolvePrefabInstance(pistol, weapon).definition;
    expect(resolved.weapon.range).toBe(200);
    expect(resolved.weapon.npcForce).toBe(0.68);
    expect(resolved.weapon.hitDecalMaterialId).toBe('mat_hitdecal_bullet_01');
  });

  it('keeps Engine Content weapons off Project Content', () => {
    const pistol = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json'),
      'utf8',
    ));
    const refs = extractAssetReferences(pistol, { ownerId: PISTOL_PREFAB_ID, ownerKind: 'prefab' });
    expect(refs.map((r) => r.targetId)).toEqual([WEAPON_PREFAB_ID]);
  });
});
