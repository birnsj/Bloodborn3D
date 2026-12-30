import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import {
  PISTOL_FIRE_SOUND_ID,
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
    expect(pistol.overrides).toEqual({ 'weapon.damage': 25 });
    const resolved = resolvePrefabInstance(pistol, weapon).definition;
    expect(resolved.weapon.damage).toBe(25);
    expect(resolved.weapon.range).toBe(200);
    expect(resolved.weapon.npcForce).toBe(0.68);
    expect(resolved.weapon.hitDecalMaterialId).toBe('mat_hitdecal_bullet_01');
    expect(resolved.weapon.fireSoundId).toBe(PISTOL_FIRE_SOUND_ID);
    expect(resolved.weapon.fireAnimationId).toBe('');
    expect(weapon.weapon.fireAnimationId).toBe('');
    expect(resolved.weapon.equipAnimationId).toBe('');
    expect(resolved.weapon.reloadAnimationId).toBe('');
    expect(resolved.weapon.holsterAnimationId).toBe('');
    expect(resolved.weapon.idleAnimationId).toBe('');
    expect(weapon.weapon.idleAnimationId).toBe('');
    const fire = registry.assets.find((a) => a.id === PISTOL_FIRE_SOUND_ID);
    expect(fire?.folder).toBe('Engine Content/Sounds');
    expect(classifyContentScope(fire)).toBe('engine');
    expect(fs.existsSync(path.join(ROOT, 'public/assets', fire.path))).toBe(true);
  });

  it('keeps Engine Content weapons off Project Content', () => {
    const pistol = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json'),
      'utf8',
    ));
    const weapon = JSON.parse(fs.readFileSync(
      path.join(ROOT, 'public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'),
      'utf8',
    ));
    const pistolRefs = extractAssetReferences(pistol, { ownerId: PISTOL_PREFAB_ID, ownerKind: 'prefab' });
    expect(pistolRefs.map((r) => r.targetId)).toEqual([WEAPON_PREFAB_ID]);
    const weaponRefs = extractAssetReferences(weapon, { ownerId: WEAPON_PREFAB_ID, ownerKind: 'prefab' });
    expect(weaponRefs.map((r) => r.targetId).sort()).toEqual(['mat_hitdecal_bullet_01', PISTOL_FIRE_SOUND_ID].sort());
    expect(weaponRefs.some((r) => r.targetId === 'anim_blockout_pistol_fire')).toBe(false);
    expect(weaponRefs.some((r) => String(r.targetId).startsWith('anim_blockout_pistol_'))).toBe(false);
    for (const id of weaponRefs.map((r) => r.targetId)) {
      const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets/registry.json'), 'utf8'));
      expect(classifyContentScope(registry.assets.find((a) => a.id === id))).toBe('engine');
    }
  });
});
