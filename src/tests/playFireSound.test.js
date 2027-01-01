import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizeMaterialDefinition } from '../materials/MaterialDefinition.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import {
  PISTOL_FIRE_SOUND_ID,
  PISTOL_PREFAB_ID,
  WEAPON_PREFAB_ID,
} from '../prefabs/weaponPrefab.js';
import { defaultPlayWeapon, loadEquippedPlayWeapon } from '../runtime/play/playWeapon.js';
import { GameRuntime } from '../runtime/GameRuntime.js';

const ENGINE_SHOTS = [
  ['aud_a8b13eab5576', 'Pistol Shot'],
  ['aud_56f1a676fa97', 'Ricochet Bullet'],
  ['aud_aa8ce09b49fe', 'Ricochet Bullet 2'],
];

const TEST_ROOM_MATERIALS = [
  'Project Content/Materials/mat_e39735621bc1.json',
  'Project Content/Materials/mat_706dc22eb794.json',
  'Project Content/Materials/mat_5dddb0c015e7.json',
  'Project Content/Materials/AI Assets/Recreate the wall material shown/mat_296850b4b9bb.json',
];

function camera() {
  return { position: { x: 0, y: 1.6, z: 0 } };
}

describe('Play fire and ricochet sounds', () => {
  const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

  it('lists the generated bullet clips in Engine Content/Sounds with readable names', () => {
    expect(registry.folders).toContain('Engine Content/Sounds');
    for (const [id, name] of ENGINE_SHOTS) {
      const entry = registry.assets.find((asset) => asset.id === id);
      expect(entry, id).toMatchObject({
        kind: 'audio',
        name,
        folder: 'Engine Content/Sounds',
        path: `Engine Content/Sounds/${id}.mp3`,
      });
      expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
    }
    expect(registry.assets.some((asset) => String(asset.folder || '').startsWith('Sounds'))).toBe(false);
    expect(registry.assets.some((asset) => asset.id === 'aud_pistol_fire')).toBe(false);
  });

  it('equips the Pistol fire sound from the Weapon parent', async () => {
    expect(defaultPlayWeapon().fireSoundId).toBe(PISTOL_FIRE_SOUND_ID);
    const pistol = normalizePrefabDefinition(JSON.parse(readFileSync(
      path.join(assetsFixtureDir, 'Engine Content/Prefabs/Weapons/prefab_weapon_pistol.json'),
      'utf8',
    )));
    const weapon = normalizePrefabDefinition(JSON.parse(readFileSync(
      path.join(assetsFixtureDir, 'Engine Content/Prefabs/Weapons/prefab_weapon.json'),
      'utf8',
    )));
    const equipped = await loadEquippedPlayWeapon({
      getPrefabDefinition: async (id) => {
        if (id === PISTOL_PREFAB_ID) return pistol;
        if (id === WEAPON_PREFAB_ID) return weapon;
        return null;
      },
    });
    expect(equipped.fireSoundId).toBe(PISTOL_FIRE_SOUND_ID);
  });

  it('plays the equipped fire sound on miss and world shots', () => {
    const played = [];
    const runtime = Object.create(GameRuntime.prototype);
    runtime._equippedWeapon = defaultPlayWeapon();
    runtime._playAudio = { play: (id) => played.push(id) };
    runtime.physics = { castPlayRay: () => null };
    runtime._npcPlay = null;
    runtime._materialSounds = { playBulletHit() { played.push('ricochet'); } };
    runtime._hitDecals = { spawn() {} };
    runtime._hitParticles = { spawn() {} };

    runtime._firePlayShot(camera(), 0.68);
    expect(played).toEqual([PISTOL_FIRE_SOUND_ID]);

    played.length = 0;
    runtime.physics = { castPlayRay: () => ({ distance: 1, actorId: 'wall' }) };
    runtime._firePlayShot(camera(), 0.68);
    expect(played).toEqual([PISTOL_FIRE_SOUND_ID, 'ricochet']);
  });

  it('assigns Ricochet Bullet to ragdoll-test-room wall and prop materials', () => {
    for (const rel of TEST_ROOM_MATERIALS) {
      const def = normalizeMaterialDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, ...rel.split('/')), 'utf8')));
      expect(def.wallSoundId, rel).toBe('aud_56f1a676fa97');
      expect(def.objectHitSoundId, rel).toBe('aud_56f1a676fa97');
    }
  });
});
