import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { createDefaultWeaponBlock } from '../prefabs/weaponPrefab.js';
import { createEquippedWeaponPlay } from '../runtime/play/equippedWeaponPlay.js';
import { weaponFireIntervalSeconds } from '../runtime/play/weaponFireRate.js';
import { weaponRangeMeters } from '../runtime/play/playShot.js';
import { enemyAiFireRate } from '../runtime/play/enemyWeaponPlay.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

describe('weapon fire rate and range units', () => {
  it('treats fireRate as shots per second and keeps default 0 unlimited', () => {
    expect(createDefaultWeaponBlock().fireRate).toBe(0);
    expect(createDefaultWeaponBlock().range).toBe(200);
    const weapon = normalizePrefabDefinition(readJson('public/assets/Engine Content/Prefabs/Weapons/prefab_weapon.json'));
    const blockout = normalizePrefabDefinition(readJson('public/assets/Project Content/Prefabs/prefab_weapon_pistol_blockout.json'));
    expect(weapon.weapon.fireRate).toBe(0);
    expect(weapon.weapon.range).toBe(200);
    expect(resolvePrefabInstance(blockout, weapon).definition.weapon.fireRate).toBe(2);
    expect(resolvePrefabInstance(blockout, weapon).definition.weapon.range).toBe(2000);
    expect(weaponFireIntervalSeconds(0)).toBe(0);
    expect(weaponFireIntervalSeconds(2)).toBeCloseTo(0.5, 6);
    expect(weaponFireIntervalSeconds(4)).toBeCloseTo(0.25, 6);
    expect(weaponRangeMeters(200)).toBeCloseTo(2, 6);
    expect(weaponRangeMeters(2000)).toBeCloseTo(20, 6);
    expect(enemyAiFireRate(0)).toBe(2);
    expect(enemyAiFireRate(5)).toBe(5);
  });

  it('keeps independent cooldowns on each weapon instance', () => {
    const a = createEquippedWeaponPlay();
    const b = createEquippedWeaponPlay();
    expect(a.canFire()).toBe(true);
    a.noteFired(4);
    expect(a.canFire()).toBe(false);
    expect(b.canFire()).toBe(true);
    a.update({ dt: 0.1 });
    expect(a.canFire()).toBe(false);
    a.update({ dt: 0.2 });
    expect(a.canFire()).toBe(true);
    const unlimited = createEquippedWeaponPlay();
    unlimited.noteFired(0);
    expect(unlimited.canFire()).toBe(true);
    const aiZero = createEquippedWeaponPlay();
    aiZero.noteFired(enemyAiFireRate(0));
    expect(aiZero.canFire()).toBe(false);
    aiZero.update({ dt: 0.4 });
    expect(aiZero.canFire()).toBe(false);
    aiZero.update({ dt: 0.1 });
    expect(aiZero.canFire()).toBe(true);
  });
});
