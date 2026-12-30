import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createPlayController,
  resolvePlaySettings,
} from '../runtime/play/createPlayController.js';
import { resolvePlayPlayerPossession } from '../runtime/play/playPlayerPossession.js';
import { loadEquippedPlayWeapon } from '../runtime/play/playWeapon.js';
import { createPlayHealth, resolvePlayHealthConfig } from '../runtime/play/playHealth.js';
import { createPrefabInstance, setOverride } from '../prefabs/prefabInstance.js';
import { createDefaultPlayerBlock, PLAYER_PREFAB_ID } from '../prefabs/playerPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createDefaultWeaponBlock, PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { playControllerDefinition } from '../assets/playControllerAssets.js';
import { ensureRapier } from '../runtime/PhysicsWorld.js';

const canvas = { addEventListener() {}, removeEventListener() {} };

function playerParent(overrides = {}) {
  return normalizePrefabDefinition({
    id: PLAYER_PREFAB_ID,
    name: 'Player',
    health: createDefaultHealthBlock({ startingHealth: 100 }),
    player: createDefaultPlayerBlock(),
    actors: [],
    ...overrides,
  });
}

describe('Play Player prefab possession', () => {
  beforeAll(async () => {
    await ensureRapier();
  });

  it('keeps legacy Character possession when no Player prefab is assigned', async () => {
    const characterDoc = {
      id: 'char_hero',
      play: { controller: 'thirdPerson', moveSpeed: 220 },
    };
    const result = await resolvePlayPlayerPossession({
      spawnComp: { characterId: 'char_hero' },
      world: { play: { controller: 'firstPerson' } },
      resolveCharacter: async (id) => (id === 'char_hero' ? characterDoc : null),
      resolveController: async () => playControllerDefinition('firstPerson'),
    });
    expect(result.mode).toBe('legacy');
    expect(result.controllerOwnsPlay).toBe(false);
    expect(result.characterDoc).toBe(characterDoc);
    expect(result.controllerDoc).toBeNull();
    expect(result.startingWeaponPrefabId).toBe(PISTOL_PREFAB_ID);
  });

  it('resolves inherited and overridden Player settings', async () => {
    const parent = playerParent();
    let child = createPrefabInstance(parent, { id: 'prefab_player_child', name: 'Hero' });
    child = setOverride(child, 'player.controllerAssetId', 'controller_thirdPerson', parent);
    child = setOverride(child, 'player.startingWeaponPrefabId', WEAPON_PREFAB_ID, parent);
    child = setOverride(child, 'health.startingHealth', 70, parent);
    const defs = {
      [parent.id]: parent,
      [child.id]: child,
      [WEAPON_PREFAB_ID]: normalizePrefabDefinition({
        id: WEAPON_PREFAB_ID,
        name: 'Weapon',
        weapon: createDefaultWeaponBlock({ damage: 0 }),
        actors: [],
      }),
    };
    const controllers = {
      controller_thirdPerson: playControllerDefinition('thirdPerson'),
      controller_firstPerson: playControllerDefinition('firstPerson'),
    };
    const result = await resolvePlayPlayerPossession({
      spawnComp: { playerPrefabId: child.id, characterId: 'char_legacy' },
      world: { play: { controller: 'firstPerson' } },
      getPrefabDefinition: async (id) => defs[id] || null,
      resolveCharacter: async () => ({ id: 'char_from_prefab', play: { controller: 'isometric' } }),
      resolveController: async (id) => controllers[id] || null,
    });
    expect(result.mode).toBe('playerPrefab');
    expect(result.controllerOwnsPlay).toBe(true);
    expect(result.playerDef.player.controllerAssetId).toBe('controller_thirdPerson');
    expect(result.playerDef.player.startingWeaponPrefabId).toBe(WEAPON_PREFAB_ID);
    expect(result.playerDef.health.startingHealth).toBe(70);
    expect(result.controllerDoc.controllerId).toBe('thirdPerson');
    expect(result.startingWeaponPrefabId).toBe(WEAPON_PREFAB_ID);
    expect(result.healthPrefabId).toBe(child.id);
  });

  it('lets the assigned Controller win over Character play and pawn', () => {
    const characterDoc = {
      play: { controller: 'isometric', moveSpeed: 120 },
      pawn: { nodes: [{ id: 'collision', kind: 'collision', shape: 'capsule', height: 90, radius: 20 }] },
    };
    const controllerDoc = playControllerDefinition('firstPerson');
    const settings = resolvePlaySettings(
      { play: { controller: 'thirdPerson' } },
      null,
      characterDoc,
      { preferController: true, controllerDoc },
    );
    expect(settings.controller).toBe('firstPerson');
    expect(settings.moveSpeed).toBe(controllerDoc.play.moveSpeed);

    const built = createPlayController({
      scene: new THREE.Scene(),
      physics: { playerBody: null },
      canvas,
      world: { play: { controller: 'thirdPerson' } },
      characterDoc,
      controllerDoc,
      controllerOwnsPlay: true,
    });
    expect(built.settings.controller).toBe('firstPerson');
    built.player.stop();
    built.pawn.dispose();
  });

  it('falls back with diagnostics when the Player prefab is missing', async () => {
    const result = await resolvePlayPlayerPossession({
      spawnComp: { playerPrefabId: 'prefab_missing', characterId: 'char_hero' },
      world: { play: { controller: 'firstPerson' } },
      getPrefabDefinition: async () => null,
      resolveCharacter: async (id) => (id === 'char_hero' ? { id, play: { controller: 'thirdPerson' } } : null),
      resolveController: async () => playControllerDefinition('firstPerson'),
    });
    expect(result.mode).toBe('legacy');
    expect(result.characterDoc.id).toBe('char_hero');
    expect(result.diagnostics.some((row) => row.includes('prefab_missing'))).toBe(true);
  });

  it('loads the assigned starting weapon and independent Player Health', async () => {
    const weapon = await loadEquippedPlayWeapon({
      getPrefabDefinition: async (id) => (id === WEAPON_PREFAB_ID
        ? { id, weapon: createDefaultWeaponBlock({ damage: 12 }) }
        : null),
    }, WEAPON_PREFAB_ID);
    expect(weapon.damage).toBe(12);

    const parent = playerParent();
    const child = setOverride(
      createPrefabInstance(parent, { id: 'prefab_player_child', name: 'Hero' }),
      'health.startingHealth',
      55,
      parent,
    );
    const getDef = async (id) => (id === child.id ? child : id === parent.id ? parent : null);
    expect(await resolvePlayHealthConfig(child.id, getDef)).toMatchObject({ startingHealth: 55 });

    const health = createPlayHealth();
    await health.start({
      actors: [{
        id: 'player',
        prefab: { instanceId: 'player', prefabId: child.id, isRoot: true },
      }],
    }, getDef);
    expect(health.get('player')).toMatchObject({ currentHealth: 55, maximumHealth: 100 });
    health.dispose();
  });
});
