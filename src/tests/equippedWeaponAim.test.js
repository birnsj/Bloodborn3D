// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import { normalizeWeaponBlock } from '../prefabs/weaponPrefab.js';
import { attachEquippedWeaponVisuals, readWeaponAttachPose } from '../runtime/play/equippedWeaponVisuals.js';
import { AIM_EYE_DISTANCE_M, createEquippedWeaponAim } from '../runtime/play/equippedWeaponAim.js';
import { createEquippedWeaponAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { createEquippedWeaponPlay } from '../runtime/play/equippedWeaponPlay.js';
import { createPlayCombatHud } from '../runtime/play/playCombatHud.js';
import { PlayInput } from '../runtime/play/playInput.js';

const readPrefab = (rel) => normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
const readClip = (id) => JSON.parse(readFileSync(path.join(projectRootDir, 'public/animations', `${id}.json`), 'utf8'));
const parent = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
const definition = resolvePrefabInstance(
  readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json'),
  parent,
).definition;

async function setup(def = definition) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  const visuals = await attachEquippedWeaponVisuals({
    camera,
    definition: def,
    weaponAttach: { position: { x: 14, y: -11, z: -32 }, rotation: { x: 0, y: 8, z: 0 } },
  });
  const aim = createEquippedWeaponAim({ camera, visuals, definition: def });
  const anim = await createEquippedWeaponAnimator({
    ...def.weapon,
    hold: visuals.hold,
    resolveAnimation: async (id) => readClip(id),
  });
  const at = (name) => visuals.hold.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  return { camera, visuals, aim, anim, at };
}

function lockPointer(el) {
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, value: el });
  document.dispatchEvent(new Event('pointerlockchange'));
}

afterEach(() => {
  delete document.pointerLockElement;
  document.body.innerHTML = '';
});

describe('aim down sights', () => {
  it('defaults and clamps Aim zoom and Aim time', () => {
    expect(definition.weapon.aimZoom).toBe(1.25);
    expect(definition.weapon.aimSeconds).toBe(0.18);
    const w = normalizeWeaponBlock({ aimZoom: 0, aimSeconds: 99 });
    expect(w.aimZoom).toBe(1);
    expect(w.aimSeconds).toBe(3);
  });

  it('centers the sights, zooms, and returns to the held pose', async () => {
    const { camera, visuals, aim, anim, at } = await setup();
    const hold = readWeaponAttachPose(visuals.hold);
    const rest = visuals.gripRoot.position.clone();

    aim.update(0.09, true);
    expect(aim.getBlend()).toBeCloseTo(0.5, 5);
    aim.update(0.1, true);
    const sight = at('sock_blockout_aim');
    expect(sight.x).toBeCloseTo(0, 5);
    expect(sight.y).toBeCloseTo(0, 5);
    expect(sight.z).toBeCloseTo(-AIM_EYE_DISTANCE_M, 5);
    // The sight line runs straight down the view axis.
    expect(at('tpl_blockout_sight').x).toBeCloseTo(0, 5);
    expect(at('tpl_blockout_sight').y).toBeCloseTo(at('tpl_blockout_rear_sight_left').y, 5);
    expect(camera.fov).toBeLessThan(55);
    expect(aim.isAimed()).toBe(true);
    expect(aim.getMotionScale()).toBeLessThan(0.5);
    expect(aim.getLookScale()).toBeCloseTo(0.8, 5);

    anim.playFire();
    anim.update(0.04);
    anim.update(0.1);
    anim.update(0.1);
    expect(at('sock_blockout_aim').x).toBeCloseTo(0, 3);
    expect(readWeaponAttachPose(visuals.hold)).toEqual(hold);

    aim.update(0.3, false);
    expect(visuals.gripRoot.position.distanceTo(rest)).toBeLessThan(1e-9);
    expect(camera.fov).toBe(60);
    aim.update(0.3, true);
    aim.reset();
    expect(camera.fov).toBe(60);
  });

  it('gives no aim to a weapon without an Aim socket', async () => {
    const { aim } = await setup({ ...definition, sockets: definition.sockets.filter((s) => s.name !== 'Aim') });
    expect(aim).toBeNull();
  });

  it('allows aiming while firing but not while drawing, reloading, or holstered', async () => {
    const { visuals, anim } = await setup();
    const play = createEquippedWeaponPlay();
    const settle = () => {
      for (let i = 0; i < 6; i += 1) anim.update(0.1);
      play.update({ anim, hold: visuals.hold });
    };
    anim.playEquip();
    expect(play.canAim(anim)).toBe(false);
    settle();
    expect(play.canAim(anim)).toBe(true);
    anim.playFire();
    expect(play.canAim(anim)).toBe(true);
    settle();
    play.reload(anim);
    expect(play.canAim(anim)).toBe(false);
    settle();
    play.toggleHolster({ anim, hold: visuals.hold });
    expect(play.canAim(anim)).toBe(false);
    settle();
    expect(play.canAim(anim)).toBe(false);
  });

  it('draws from and holsters below the bottom of the view', async () => {
    const { camera, visuals, anim } = await setup();
    const top = () => {
      camera.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(visuals.animRoot);
      let max = -Infinity;
      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) max = Math.max(max, new THREE.Vector3(x, y, z).project(camera).y);
        }
      }
      return max;
    };
    expect(top()).toBeGreaterThan(-1);
    anim.playEquip();
    anim.update(0);
    expect(top()).toBeLessThan(-1);
    for (let i = 0; i < 5; i += 1) anim.update(0.1);
    anim.playHolster();
    for (const dt of [0.1, 0.1, 0.1, 0.045]) anim.update(dt);
    expect(top()).toBeLessThan(-1);
  });

  it('holds aim with the right mouse button only under pointer lock', () => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const input = new PlayInput({ canvas });
    input.start();
    const press = (type) => document.dispatchEvent(new MouseEvent(type, { button: 2, cancelable: true }));
    press('mousedown');
    expect(input.isAimHeld()).toBe(false);
    lockPointer(canvas);
    press('mousedown');
    input.consumeReload();
    input.consumeHolsterToggle();
    expect(input.isAimHeld()).toBe(true);
    expect(press('contextmenu')).toBe(false);
    press('mouseup');
    expect(input.isAimHeld()).toBe(false);
    press('mousedown');
    lockPointer(null);
    expect(input.isAimHeld()).toBe(false);
    input.stop();
  });

  it('hides only the crosshair', () => {
    const hud = createPlayCombatHud({ parent: document.body });
    const cross = document.querySelector('[data-testid="play-crosshair"]');
    hud.setCrosshairVisible(false);
    expect(cross.style.visibility).toBe('hidden');
    expect(hud.isVisible()).toBe(true);
    hud.setCrosshairVisible(true);
    expect(cross.style.visibility).toBe('');
    hud.dispose();
  });
});
