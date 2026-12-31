import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir, projectRootDir } from './helpers/fixturePaths.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { resolvePrefabInstance } from '../prefabs/prefabInstance.js';
import {
  DEFAULT_WORLD_PLAY,
  mergeWorldPlay,
  normalizeWorldPlay,
} from '../core/worldPlay.js';
import { World } from '../core/World.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { toMeters } from '../core/units.js';
import {
  attachEquippedWeaponVisuals,
  readWeaponAttachPose,
  WEAPON_ANIM_ROOT_NAME,
  WEAPON_HOLD_NAME,
  WEAPON_MOTION_NAME,
} from '../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from '../runtime/play/equippedWeaponAnimator.js';
import { createFirstPersonMotion } from '../runtime/play/firstPersonMotion.js';
import { drawFirstPersonWeaponOverlay } from '../runtime/play/firstPersonWeaponOverlay.js';
import { cameraShotRay } from '../runtime/play/playShot.js';
import { resolvePlaySettings } from '../runtime/play/createPlayController.js';
import { normalizePlayControllerDefinition } from '../assets/playControllerAssets.js';

const PUBLIC = path.join(projectRootDir, 'public');

function readPrefab(rel) {
  return normalizePrefabDefinition(JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8')));
}

function enabledMotion(partial = {}) {
  return normalizeWorldPlay({
    firstPerson: {
      motion: {
        gunLag: { enabled: true, ...(partial.gunLag || {}) },
        headBob: { enabled: true, ...(partial.headBob || {}) },
      },
    },
  }).firstPerson.motion;
}

function fakePhysics({ speed = 4.5, grounded = true } = {}) {
  return {
    playerBody: {
      linvel: () => ({ x: speed, y: grounded ? 0 : 3.2, z: 0 }),
    },
    isPlayerGrounded: () => grounded,
  };
}

function makeCamera() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
  camera.position.set(0, 0.8, 0);
  camera.rotation.set(0, 0, 0);
  return camera;
}

async function attachBlockout(camera) {
  const weapon = readPrefab('Engine Content/Prefabs/Weapons/prefab_weapon.json');
  const blockout = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
  return attachEquippedWeaponVisuals({
    camera,
    definition: resolvePrefabInstance(blockout, weapon).definition,
    weaponAttach: {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 8, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  });
}

function runLook(motion, look, { fps, seconds, yawRate }) {
  const dt = 1 / fps;
  const steps = Math.round(seconds * fps);
  for (let i = 0; i < steps; i += 1) {
    look.yaw = yawRate * dt;
    look.pitch = 0;
    motion.update(dt);
  }
}

describe('first-person motion settings', () => {
  it('defaults every effect off and fills missing blocks', () => {
    const motion = normalizeWorldPlay({ firstPerson: { eyeHeight: 160 } }).firstPerson.motion;
    expect(motion).toEqual(DEFAULT_WORLD_PLAY.firstPerson.motion);
    expect(motion.gunLag.enabled).toBe(false);
    expect(motion.headBob.enabled).toBe(false);
  });

  it('ships the built-in First Person controller with Gun Lag and Head Bob on', () => {
    const file = path.join(assetsFixtureDir, 'Engine Content/Controllers/controller_firstPerson.json');
    const controllerDoc = normalizePlayControllerDefinition(JSON.parse(readFileSync(file, 'utf8')));
    const settings = resolvePlaySettings(
      { play: DEFAULT_WORLD_PLAY },
      null,
      null,
      { preferController: true, controllerDoc },
    );
    const shipped = settings.firstPerson.motion;
    expect(shipped.gunLag).toEqual({ ...DEFAULT_WORLD_PLAY.firstPerson.motion.gunLag, enabled: true });
    expect(shipped.gunLag.overshoot).toBeGreaterThan(0);
    expect(shipped.headBob.enabled).toBe(true);
    expect(shipped.headBob.vertical).toBeGreaterThan(DEFAULT_WORLD_PLAY.firstPerson.motion.headBob.vertical);
  });

  it('clamps motion values and keeps independent toggles', () => {
    const next = normalizeWorldPlay({
      firstPerson: {
        motion: {
          gunLag: { enabled: true, horizontal: 99, recovery: 0, overshoot: 5 },
          gunSway: { enabled: false, frequency: 20 },
          headBob: { enabled: true, vertical: -4, frequency: 20 },
        },
      },
    }).firstPerson.motion;
    expect(next.gunLag.enabled).toBe(true);
    expect(next.gunSway).toBeUndefined();
    expect(next.headBob.enabled).toBe(true);
    expect(next.gunLag.horizontal).toBe(8);
    expect(next.gunLag.recovery).toBe(0.5);
    expect(next.gunLag.overshoot).toBe(0.8);
    expect(next.headBob.frequency).toBe(6);
    expect(next.headBob.vertical).toBe(0);
  });

  it('deep-merges one motion field without clearing the others', () => {
    const merged = mergeWorldPlay(DEFAULT_WORLD_PLAY, {
      firstPerson: { motion: { gunLag: { enabled: true } } },
    });
    expect(merged.firstPerson.motion.gunLag.enabled).toBe(true);
    expect(merged.firstPerson.motion.headBob.enabled).toBe(false);
    expect(merged.firstPerson.fov).toBe(DEFAULT_WORLD_PLAY.firstPerson.fov);
    const again = mergeWorldPlay(merged, { firstPerson: { eyeHeight: 150 } });
    expect(again.firstPerson.eyeHeight).toBe(150);
    expect(again.firstPerson.motion.gunLag.enabled).toBe(true);
  });

  it('round-trips motion settings through level serialize/load', () => {
    const world = new World({
      name: 'MotionCam',
      play: mergeWorldPlay(DEFAULT_WORLD_PLAY, {
        firstPerson: { motion: { headBob: { enabled: true, vertical: 1.8 } } },
      }),
    });
    const restored = deserializeLevel(serializeLevel(world));
    expect(restored.play.firstPerson.motion.headBob.enabled).toBe(true);
    expect(restored.play.firstPerson.motion.headBob.vertical).toBe(1.8);
    expect(restored.play.firstPerson.motion.gunLag.enabled).toBe(false);
  });
});

describe('first-person motion runtime', () => {
  it('keeps rest poses when every effect is off', async () => {
    const camera = makeCamera();
    const attached = await attachBlockout(camera);
    const restY = camera.position.y;
    const motion = createFirstPersonMotion({
      camera,
      physics: fakePhysics(),
      getLookDelta: () => ({ yaw: 0.2, pitch: 0.1 }),
      getMotionSettings: () => DEFAULT_WORLD_PLAY.firstPerson.motion,
    });
    motion.update(1 / 60);
    expect(camera.position.y).toBe(restY);
    expect(attached.motion.position.x).toBe(0);
    expect(attached.motion.rotation.y).toBe(0);
    expect(readWeaponAttachPose(attached.hold).position).toEqual({ x: 14, y: -11, z: -32 });
    attached.dispose();
  });

  it('applies lag and bob independently and preserves weaponAttach', async () => {
    const camera = makeCamera();
    const attached = await attachBlockout(camera);
    const look = { yaw: 0.08, pitch: 0.04 };
    const settings = enabledMotion({
      headBob: { enabled: false },
    });
    const motion = createFirstPersonMotion({
      camera,
      physics: fakePhysics({ speed: 0 }),
      getLookDelta: () => look,
      getMotionSettings: () => settings,
    });
    motion.update(1 / 60);
    expect(Math.abs(attached.motion.position.x) + Math.abs(attached.motion.rotation.y)).toBeGreaterThan(0);
    expect(camera.position.y).toBeCloseTo(0.8, 6);

    settings.gunLag.enabled = false;
    motion.update(1 / 60);
    expect(readWeaponAttachPose(attached.hold).rotation.y).toBeCloseTo(8, 5);

    settings.headBob.enabled = true;
    camera.position.set(0, 0.8, 0);
    const physics = fakePhysics({ speed: 4.5, grounded: true });
    const bobMotion = createFirstPersonMotion({
      camera,
      physics,
      getLookDelta: () => ({ yaw: 0, pitch: 0 }),
      getMotionSettings: () => settings,
    });
    for (let i = 0; i < 20; i += 1) {
      camera.position.set(0, 0.8, 0);
      bobMotion.update(1 / 60);
    }
    expect(Math.abs(camera.position.y - 0.8) + Math.abs(camera.position.x)).toBeGreaterThan(0.0005);
    attached.dispose();
  });

  it('matches look-lag magnitude at 30, 60, and 120 FPS', () => {
    const yawRate = 1.6;
    const magnitudes = [30, 60, 120].map((fps) => {
      const camera = makeCamera();
      const node = new THREE.Group();
      node.name = WEAPON_MOTION_NAME;
      camera.add(node);
      const look = { yaw: 0, pitch: 0 };
      const motion = createFirstPersonMotion({
        camera,
        physics: fakePhysics({ speed: 0 }),
        getLookDelta: () => look,
        getMotionSettings: () => enabledMotion({
          headBob: { enabled: false },
        }),
      });
      runLook(motion, look, { fps, seconds: 0.5, yawRate });
      return Math.abs(node.position.x);
    });
    expect(magnitudes[0]).toBeGreaterThan(0.001);
    expect(magnitudes[1]).toBeCloseTo(magnitudes[0], 3);
    expect(magnitudes[2]).toBeCloseTo(magnitudes[0], 3);
  });

  it('swings past rest after a turn stops, then settles; zero overshoot does not', () => {
    const swing = (overshoot, fps = 60) => {
      const camera = makeCamera();
      const node = new THREE.Group();
      node.name = WEAPON_MOTION_NAME;
      camera.add(node);
      const look = { yaw: 0, pitch: 0 };
      const motion = createFirstPersonMotion({
        camera,
        physics: fakePhysics({ speed: 0 }),
        getLookDelta: () => look,
        getMotionSettings: enabledMotion({ gunLag: { overshoot }, headBob: { enabled: false } }),
      });
      runLook(motion, look, { fps, seconds: 2, yawRate: 2 });
      const held = -node.position.x;
      let past = 0;
      look.yaw = 0;
      for (let i = 0; i < fps * 3; i += 1) {
        motion.update(1 / fps);
        past = Math.max(past, node.position.x);
      }
      return { held, ratio: past / held, end: Math.abs(node.position.x) };
    };
    const springy = swing(0.4);
    expect(springy.held).toBeGreaterThan(toMeters(0.8));
    expect(springy.ratio).toBeGreaterThan(0.25);
    expect(springy.ratio).toBeLessThan(0.45);
    expect(springy.end).toBeLessThan(1e-5);
    expect(swing(0.4, 30).ratio).toBeCloseTo(springy.ratio, 1);
    expect(swing(0).ratio).toBe(0);
  });

  it('recovers to rest after look, walk, jump, and stop, and resets on restart', async () => {
    const camera = makeCamera();
    const attached = await attachBlockout(camera);
    const look = { yaw: 0.1, pitch: 0 };
    let grounded = true;
    let speed = 4.5;
    const physics = {
      playerBody: { linvel: () => ({ x: speed, y: grounded ? 0 : 3, z: 0 }) },
      isPlayerGrounded: () => grounded,
    };
    const motion = createFirstPersonMotion({
      camera,
      physics,
      getLookDelta: () => look,
      getMotionSettings: () => enabledMotion(),
    });
    for (let i = 0; i < 12; i += 1) {
      camera.position.set(0, 0.8, 0);
      motion.update(1 / 60);
    }
    look.yaw = 0;
    grounded = false;
    speed = 0;
    for (let i = 0; i < 150; i += 1) {
      camera.position.set(0, 0.8, 0);
      motion.update(1 / 60);
    }
    expect(Math.abs(attached.motion.position.x)).toBeLessThan(0.0004);
    expect(Math.abs(attached.motion.rotation.y)).toBeLessThan(0.0004);
    expect(Math.abs(camera.position.x)).toBeLessThan(0.0004);
    expect(Math.abs(camera.position.y - 0.8)).toBeLessThan(0.0004);

    grounded = true;
    speed = 4.5;
    look.yaw = 0.1;
    motion.update(1 / 60);
    motion.reset();
    camera.position.set(0, 0.8, 0);
    expect(attached.motion.position.x).toBe(0);
    expect(camera.position.y).toBe(0.8);
    attached.dispose();
  });

  it('keeps clip playback and overlay drawing while motion is active', async () => {
    const camera = makeCamera();
    const scene = new THREE.Scene();
    scene.add(camera);
    const attached = await attachBlockout(camera);
    const motion = createFirstPersonMotion({
      camera,
      physics: fakePhysics(),
      getLookDelta: () => ({ yaw: 0.05, pitch: 0 }),
      getMotionSettings: () => enabledMotion(),
    });
    const animator = await createEquippedWeaponAnimator({
      hold: attached.hold,
      fireAnimationId: 'anim_blockout_pistol_fire',
      resolveAnimation: async () => JSON.parse(readFileSync(path.join(PUBLIC, 'animations', 'anim_blockout_pistol_fire.json'), 'utf8')),
    });
    animator.playFire();
    for (let i = 0; i < 4; i += 1) {
      camera.position.set(0, 0.8, 0);
      animator.update(0.03);
      motion.update(1 / 60);
    }
    const anim = attached.hold.getObjectByName(WEAPON_ANIM_ROOT_NAME);
    expect(Math.abs(anim.position.y) + Math.abs(anim.position.z)).toBeGreaterThan(0);
    expect(readWeaponAttachPose(attached.hold).position.x).toBe(14);
    expect(camera.getObjectByName(WEAPON_HOLD_NAME)).toBe(attached.hold);

    const renderer = {
      autoClear: true,
      toneMapping: THREE.NoToneMapping,
      toneMappingExposure: 1,
      shadowMap: { autoUpdate: true, needsUpdate: true },
      clearDepth() {},
      render() {},
    };
    expect(drawFirstPersonWeaponOverlay({ renderer, scene, camera })).toBe(true);

    camera.updateMatrixWorld(true);
    const ray = cameraShotRay(camera);
    expect(ray.origin.y).toBeCloseTo(camera.position.y, 5);
    animator.dispose();
    attached.dispose();
    expect(camera.getObjectByName(WEAPON_MOTION_NAME)).toBeUndefined();
  });

  it('does not accumulate camera bob when the rest pose is restored each frame', () => {
    const camera = makeCamera();
    const motion = createFirstPersonMotion({
      camera,
      physics: fakePhysics(),
      getLookDelta: () => ({ yaw: 0, pitch: 0 }),
      getMotionSettings: () => enabledMotion({
        gunLag: { enabled: false },
      }),
    });
    let peak = 0;
    for (let i = 0; i < 45; i += 1) {
      camera.position.set(0, 0.8, 0);
      motion.update(1 / 60);
      peak = Math.max(peak, Math.abs(camera.position.y - 0.8));
    }
    expect(peak).toBeGreaterThan(toMeters(0.2));
    expect(peak).toBeLessThan(toMeters(3));
    camera.position.set(0, 0.8, 0);
    motion.dispose();
    expect(camera.position.y).toBe(0.8);
  });
});
