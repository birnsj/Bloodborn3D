// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { PlayInput } from '../runtime/play/playInput.js';
import {
  attachEquippedWeaponVisuals,
  WEAPON_ANIM_ROOT_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { createEquippedWeaponPlay } from '../runtime/play/equippedWeaponPlay.js';
import { drawFirstPersonWeaponOverlay } from '../runtime/play/firstPersonWeaponOverlay.js';

const PUBLIC = path.join(projectRootDir, 'public');

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

function readClip(id) {
  return JSON.parse(readFileSync(path.join(PUBLIC, 'animations', `${id}.json`), 'utf8'));
}

function press(code, extra = {}) {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, ...extra }));
}

async function bindBlockout() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  const scene = new THREE.Scene();
  scene.add(camera);
  const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
  const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
  const definition = resolvePrefabInstance(blockout, weapon).definition;
  const attached = await attachEquippedWeaponVisuals({
    camera,
    definition,
    weaponAttach: {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  });
  const animator = await createEquippedWeaponAnimator({
    hold: attached.hold,
    fireAnimationId: definition.weapon.fireAnimationId,
    equipAnimationId: definition.weapon.equipAnimationId,
    reloadAnimationId: definition.weapon.reloadAnimationId,
    holsterAnimationId: definition.weapon.holsterAnimationId,
    idleAnimationId: definition.weapon.idleAnimationId,
    resolveAnimation: async (id) => readClip(id),
  });
  return { camera, scene, attached, animator };
}

describe('Play Reload and Holster keys', () => {
  it('queues R and H once and ignores repeats and typing targets', () => {
    const input = new PlayInput({ canvas: document.createElement('canvas') });
    input.start();
    press('KeyR');
    press('KeyR', { repeat: true });
    press('KeyH');
    expect(input.consumeReload()).toBe(true);
    expect(input.consumeReload()).toBe(false);
    expect(input.consumeHolsterToggle()).toBe(true);
    expect(input.consumeHolsterToggle()).toBe(false);

    const field = document.createElement('input');
    document.body.appendChild(field);
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
    expect(input.consumeReload()).toBe(false);
    field.remove();
    input.stop();
  });

  it('plays Reload from R while drawn and blocks fire during Reload', async () => {
    const { attached, animator } = await bindBlockout();
    const play = createEquippedWeaponPlay();
    const slide = attached.hold.getObjectByName('tpl_blockout_slide');
    const slideRestZ = slide.position.z;

    expect(play.reload(animator)).toBe(true);
    expect(animator.getPlayingSlot()).toBe('reload');
    animator.update(0.16);
    expect(slide.position.z).toBeGreaterThan(slideRestZ + 0.02);
    expect(play.canFire(animator)).toBe(false);
    expect(play.reload(animator)).toBe(false);

    for (let i = 0; i < 10; i += 1) animator.update(0.05);
    expect(play.canFire(animator)).toBe(true);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(slide.position.z).toBeCloseTo(slideRestZ, 6);

    animator.dispose();
    attached.dispose();
  });

  it('holsters with H, hides the hold, then draws with Equip on the next H', async () => {
    const { camera, scene, attached, animator } = await bindBlockout();
    const play = createEquippedWeaponPlay();
    const animRoot = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    const renderer = {
      autoClear: true,
      toneMapping: THREE.NoToneMapping,
      toneMappingExposure: 1,
      shadowMap: { autoUpdate: true, needsUpdate: true },
      clearDepth() {},
      render() {},
    };

    expect(play.toggleHolster({ anim: animator, hold: attached.hold })).toBe(true);
    expect(animator.getPlayingSlot()).toBe('holster');
    animator.update(0.1);
    animator.update(0.1);
    play.update({ anim: animator, hold: attached.hold });
    expect(animRoot.position.y).toBeLessThan(-0.02);
    expect(attached.hold.visible).toBe(true);
    expect(play.canFire(animator)).toBe(false);

    for (let i = 0; i < 8; i += 1) {
      animator.update(0.05);
      play.update({ anim: animator, hold: attached.hold });
    }
    expect(play.isDrawn()).toBe(false);
    expect(attached.hold.visible).toBe(false);
    expect(animator.getPlayingSlot()).toBeNull();
    expect(drawFirstPersonWeaponOverlay({ renderer, scene, camera })).toBe(false);
    expect(play.reload(animator)).toBe(false);
    expect(play.canFire(animator)).toBe(false);

    expect(play.toggleHolster({ anim: animator, hold: attached.hold })).toBe(true);
    expect(attached.hold.visible).toBe(true);
    expect(animator.getPlayingSlot()).toBe('equip');
    animator.update(0.01);
    expect(animRoot.position.y).toBeLessThan(-0.02);
    for (let i = 0; i < 10; i += 1) animator.update(0.05);
    expect(play.isDrawn()).toBe(true);
    expect(play.canFire(animator)).toBe(true);
    expect(animator.getPlayingSlot()).toBe('idle');
    expect(drawFirstPersonWeaponOverlay({ renderer, scene, camera })).toBe(true);

    animator.dispose();
    attached.dispose();
  });
});
