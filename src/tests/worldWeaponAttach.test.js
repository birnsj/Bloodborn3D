import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import {
  attachEquippedWeaponVisuals,
  attachWorldWeaponVisuals,
  FIRST_PERSON_WEAPON_LAYER,
  WEAPON_HOLD_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponMuzzleFlash } from '../runtime/play/equippedWeaponMuzzleFlash.js';
import { createParticleSim } from '../particles/particleSim.js';

function readJson(rel) {
  return JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8'));
}

function blockoutDefinition() {
  const parent = normalizePrefabDefinition(readJson('Engine Content/Prefabs/Weapons/prefab_weapon.json'));
  const blockout = normalizePrefabDefinition(readJson('Project Content/Prefabs/prefab_weapon_pistol_blockout.json'));
  return resolvePrefabInstance(blockout, parent).definition;
}

function fakeVisual(def) {
  const sim = createParticleSim(def, { restartOneShots: false, varyOnReset: true });
  const root = new THREE.Group();
  root.add(new THREE.Points());
  return {
    root,
    sim,
    restart: vi.fn(() => { sim.reset(); sim.update(1 / 60); }),
    advance: (dt) => sim.update(dt).activeCount,
    dispose: vi.fn(),
  };
}

describe('world weapon attach', () => {
  it('parents the same Grip hold to a world socket without the first-person layer', async () => {
    const parent = new THREE.Group();
    parent.name = 'sock_keeper_righthand';
    const definition = blockoutDefinition();
    const world = await attachWorldWeaponVisuals({ parent, definition });
    expect(world?.hold?.name).toBe(WEAPON_HOLD_NAME);
    expect(world.hold.parent?.parent).toBe(parent);
    expect(world.hold.getObjectByName('sock_blockout_grip')).toBeTruthy();
    expect(world.hold.getObjectByName('sock_blockout_muzzle')).toBeTruthy();
    let fpLayer = false;
    world.hold.traverse((obj) => {
      if (obj.layers.mask === (1 << FIRST_PERSON_WEAPON_LAYER)) fpLayer = true;
    });
    expect(fpLayer).toBe(false);

    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
    const firstPerson = await attachEquippedWeaponVisuals({ camera, definition });
    expect(firstPerson.hold.layers.mask).toBe(1 << FIRST_PERSON_WEAPON_LAYER);
    world.dispose();
    firstPerson.dispose();
  });

  it('plays a world-space muzzle flash and light without parenting the light to a camera', async () => {
    const parent = new THREE.Group();
    const scene = new THREE.Scene();
    scene.add(parent);
    const definition = blockoutDefinition();
    const visuals = await attachWorldWeaponVisuals({ parent, definition });
    const fx = readJson('Project Content/Particles/Combat/fx_pistol_muzzle_flash.json');
    let visual = null;
    const flash = await createEquippedWeaponMuzzleFlash({
      lightParent: scene,
      firstPersonLayer: false,
      visuals,
      definition,
      assetResolver: { getParticleDefinition: async () => fx },
      createVisual: async (def) => { visual = fakeVisual(def); return visual; },
    });
    expect(flash).toBeTruthy();
    expect(flash.light.parent).toBe(scene);
    flash.fire();
    flash.update(1 / 60);
    expect(flash.light.intensity).toBeGreaterThan(0);
    const tip = flash.anchor.getWorldPosition(new THREE.Vector3());
    expect(flash.light.position.distanceTo(tip)).toBeLessThan(1e-5);
    flash.dispose();
    visuals.dispose();
  });
});
