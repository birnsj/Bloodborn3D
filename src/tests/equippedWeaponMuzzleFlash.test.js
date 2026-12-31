import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { normalizeWeaponBlock } from '../prefabs/weaponPrefab.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';
import { createParticleSim } from '../particles/particleSim.js';
import { attachEquippedWeaponVisuals, FIRST_PERSON_WEAPON_LAYER } from '../runtime/play/equippedWeaponVisuals.js';
import {
  createEquippedWeaponMuzzleFlash,
  muzzleLightSeconds,
} from '../runtime/play/equippedWeaponMuzzleFlash.js';

const readJson = (rel) => JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8'));
const FX_ID = 'fx_pistol_muzzle_flash';
const fx = readJson(`Project Content/Particles/Combat/${FX_ID}.json`);
const parent = normalizePrefabDefinition(readJson('Engine Content/Prefabs/Weapons/prefab_weapon.json'));
const blockout = normalizePrefabDefinition(readJson('Project Content/Prefabs/prefab_weapon_pistol_blockout.json'));
const definition = resolvePrefabInstance(blockout, parent).definition;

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

async function setup(def = definition) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  const visuals = await attachEquippedWeaponVisuals({
    camera,
    definition: def,
    weaponAttach: { position: { x: 14, y: -11, z: -32 } },
  });
  let visual = null;
  const createVisual = vi.fn(async (d) => { visual = fakeVisual(d); return visual; });
  const flash = await createEquippedWeaponMuzzleFlash({
    camera,
    visuals,
    definition: def,
    assetResolver: { getParticleDefinition: async (id) => (id === FX_ID ? fx : null) },
    qualityId: 'low',
    createVisual,
  });
  return { camera, visuals, flash, visual, createVisual };
}

const run = (flash, seconds) => {
  for (let i = 0; i < Math.round(seconds * 60); i += 1) flash.update(1 / 60);
};

describe('equipped weapon muzzle flash', () => {
  it('is off by default and tracks the flash effect as a reference', () => {
    expect(parent.weapon.muzzleFlashParticleAssetId).toBe('');
    expect(parent.weapon.muzzleLightIntensity).toBe(0);
    const w = normalizeWeaponBlock({ muzzleLightColor: 'nope', muzzleLightIntensity: -3, muzzleLightRange: 1 });
    expect([w.muzzleLightColor, w.muzzleLightIntensity, w.muzzleLightRange]).toEqual(['#ffb45a', 0, 10]);
    const refs = extractAssetReferences(blockout, { ownerId: blockout.id, ownerKind: 'prefab' });
    expect(refs.find((r) => r.targetId === FX_ID)?.soft).toBe(false);
    expect(readJson('registry.json').assets.some((a) => a.id === FX_ID)).toBe(true);
  });

  it('starts the flash and light together at the barrel tip and fades the light with the flash', async () => {
    const { camera, visuals, flash, visual, createVisual } = await setup();
    expect(createVisual.mock.calls[0][1]).toMatchObject({ held: true, qualityId: 'low' });
    expect(visual.root.children[0].layers.mask).toBe(1 << FIRST_PERSON_WEAPON_LAYER);
    expect(flash.anchor.visible).toBe(false);
    expect(flash.light.intensity).toBe(0);
    expect(flash.light.parent).toBe(camera);

    flash.fire();
    flash.update(1 / 60);
    expect(flash.anchor.visible).toBe(true);
    expect(flash.light.intensity).toBe(definition.weapon.muzzleLightIntensity);
    const tip = flash.anchor.getWorldPosition(new THREE.Vector3());
    expect(flash.light.position.distanceTo(tip)).toBeLessThan(1e-6);
    expect(tip.z).toBeLessThan(-0.5);
    const forward = new THREE.Vector3(0, 1, 0).transformDirection(flash.anchor.matrixWorld);
    expect(forward.z).toBeLessThan(-0.95);

    flash.update(1 / 60);
    expect(flash.light.intensity).toBeGreaterThan(0);
    expect(flash.light.intensity).toBeLessThan(definition.weapon.muzzleLightIntensity);
    run(flash, muzzleLightSeconds(fx));
    expect(flash.light.intensity).toBe(0);
    // Smoke outlasts the light.
    expect(flash.anchor.visible).toBe(true);
    run(flash, 1);
    expect(flash.isActive()).toBe(false);
    expect(flash.anchor.visible).toBe(false);

    flash.fire();
    expect(visual.restart).toHaveBeenCalledTimes(2);
    visuals.hold.visible = false;
    flash.update(1 / 60);
    expect(flash.light.intensity).toBe(0);
    expect(flash.light.parent).toBe(camera);

    flash.dispose();
    expect(visual.dispose).toHaveBeenCalled();
    expect(flash.light.parent).toBeNull();
    expect(flash.anchor.parent).toBeNull();
  });

  it('times the light from the glowing emitters', () => {
    expect(muzzleLightSeconds(fx)).toBeCloseTo(0.1, 5);
    expect(muzzleLightSeconds(null)).toBeCloseTo(0.08, 5);
  });

  it('works with only a light, and not without a Muzzle socket', async () => {
    const lightOnly = await setup({ ...definition, weapon: { ...definition.weapon, muzzleFlashParticleAssetId: '' } });
    lightOnly.flash.fire();
    expect(lightOnly.flash.light.intensity).toBeGreaterThan(0);
    const noSocket = await setup({ ...definition, sockets: definition.sockets.filter((s) => s.name !== 'Muzzle') });
    expect(noSocket.flash).toBeNull();
    const off = await setup({ ...definition, weapon: parent.weapon });
    expect(off.flash).toBeNull();
  });
});
