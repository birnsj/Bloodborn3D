/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';
import { GameRuntime } from '../runtime/GameRuntime.js';
import { ensureRapier, PhysicsWorld, PHYSICS_FIXED_DT } from '../runtime/PhysicsWorld.js';
import {
  playControlsPrompt,
  playShotRay,
  shooterChest,
  updatePlayFacing,
  yawFacing,
} from '../runtime/play/playAim.js';
import { pickNpcAlongRay } from '../runtime/play/npcPlaySystem.js';
import { PlayerPawn } from '../runtime/play/PlayerPawn.js';
import { PlayInput } from '../runtime/play/playInput.js';
import { ThirdPersonController } from '../runtime/play/ThirdPersonController.js';

/** Player capsule 1.6 m tall standing on the floor at the origin, so the chest is at 1.12 m. */
function physics({ castPlayRay = () => null } = {}) {
  return {
    getPlayerPositionMeters: () => ({ x: 0, y: 0.8, z: 0 }),
    getPawn: () => ({ capsule: { height: 1.6 } }),
    castPlayRay,
  };
}

function npc(actorId, x, y, z) {
  const root = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.5));
  root.position.set(x, y, z);
  root.updateMatrixWorld(true);
  return { actorId, root, ragdolled: false };
}

/** Third-person view: behind the shooter and 0.4 m to the right, looking along -Z. */
function shoulderCamera(distance = 3.5) {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
  camera.position.set(0.4, 1.34, distance);
  camera.updateMatrixWorld(true);
  return camera;
}

/** Orthographic view from above at 45 degrees, with 8 m from the centre to the top edge. */
function isoCamera(distance = 12) {
  const camera = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.05, 500);
  camera.position.set(0, 0.8 + distance * Math.SQRT1_2, distance * Math.SQRT1_2);
  camera.lookAt(0, 0.8, 0);
  camera.updateMatrixWorld(true);
  return camera;
}

function cursorAt(camera, x, y, z) {
  const p = new THREE.Vector3(x, y, z).project(camera);
  return { x: p.x, y: p.y };
}

const crosshair = { aimMode: 'crosshair' };
const cursorPlayer = (cursor, yaw = 0) => ({
  aimMode: 'cursor', yaw, facingYaw: null, input: { getCursorNdc: () => cursor },
});

const distanceTo = (ray, point) => new THREE.Ray(
  new THREE.Vector3(ray.origin.x, ray.origin.y, ray.origin.z),
  new THREE.Vector3(ray.dir.x, ray.dir.y, ray.dir.z),
).distanceToPoint(point);

describe('first-person aim', () => {
  it('fires along the camera, as before', () => {
    const camera = shoulderCamera();
    const ray = playShotRay({ player: {}, camera, physics: physics(), targets: [] });
    expect(ray.origin).toEqual({ x: 0.4, y: 1.34, z: 3.5 });
    expect(ray.dir.z).toBeCloseTo(-1);
  });
});

describe('third-person aim', () => {
  it('measures a 2 m range from the shooter, not from a camera 3.5 m away', () => {
    const target = npc('a', 0.4, 0.85, -1.5);
    const ray = playShotRay({ player: crosshair, camera: shoulderCamera(), physics: physics(), targets: [target] });
    expect(ray.origin).toEqual(shooterChest(physics()));
    expect(pickNpcAlongRay([target], ray.origin, ray.dir, 2)?.actorId).toBe('a');
    expect(pickNpcAlongRay([target], ray.origin, ray.dir, 1)).toBeNull();
  });

  it('ignores what stands between the camera and the shooter', () => {
    const between = npc('between', 0.4, 0.85, 1.5);
    const ahead = npc('ahead', 0.4, 0.85, -1.5);
    const ray = playShotRay({
      player: crosshair, camera: shoulderCamera(), physics: physics(), targets: [between, ahead],
    });
    expect(pickNpcAlongRay([between, ahead], ray.origin, ray.dir, 2)?.actorId).toBe('ahead');
  });

  it('aims at the world point under the crosshair and starts looking at the shooter', () => {
    const castPlayRay = vi.fn(() => ({ distance: 4 }));
    const ray = playShotRay({ player: crosshair, camera: shoulderCamera(), physics: physics({ castPlayRay }), targets: [] });
    expect(castPlayRay.mock.calls[0][0].z).toBeCloseTo(0);
    expect(distanceTo(ray, new THREE.Vector3(0.4, 1.34, -4))).toBeLessThan(1e-6);
  });

  it('does not swing sideways when a wall is right in front', () => {
    const castPlayRay = () => ({ distance: 0.02 });
    const ray = playShotRay({ player: crosshair, camera: shoulderCamera(), physics: physics({ castPlayRay }), targets: [] });
    expect(ray.dir.z).toBeLessThan(-0.8);
  });
});

describe('isometric aim', () => {
  it('fires level at chest height toward the cursor', () => {
    const camera = isoCamera();
    const cursor = cursorAt(camera, 3, 1.12, 0);
    const ray = playShotRay({ player: cursorPlayer(cursor), camera, physics: physics(), targets: [] });
    expect(ray.origin).toEqual(shooterChest(physics()));
    expect(ray.dir.x).toBeCloseTo(1);
    expect(ray.dir.y).toBeCloseTo(0);
  });

  it('gives the same shot however far away the camera is', () => {
    const near = isoCamera(12);
    const far = isoCamera(40);
    const target = npc('a', 1.5, 0.85, 0);
    const shot = (camera) => playShotRay({
      player: cursorPlayer(cursorAt(camera, 1.5, 0.85, 0)), camera, physics: physics(), targets: [target],
    });
    expect(shot(far).dir.x).toBeCloseTo(shot(near).dir.x, 3);
    expect(pickNpcAlongRay([target], shot(far).origin, shot(far).dir, 2)?.actorId).toBe('a');
  });

  it('aims up at an NPC under the cursor', () => {
    const camera = isoCamera();
    const target = npc('high', 0, 3, -2);
    const cursor = cursorAt(camera, 0, 3, -2);
    const ray = playShotRay({ player: cursorPlayer(cursor), camera, physics: physics(), targets: [target] });
    expect(ray.dir.y).toBeGreaterThan(0.3);
    expect(pickNpcAlongRay([target], ray.origin, ray.dir, 5)?.actorId).toBe('high');
  });

  it('fires the way the character faces before there is a cursor', () => {
    const ray = playShotRay({
      player: cursorPlayer(null, Math.PI / 2), camera: isoCamera(), physics: physics(), targets: [],
    });
    expect(ray.dir.x).toBeCloseTo(-1);
    expect(ray.dir.y).toBe(0);
  });

  it('turns the character to the cursor without turning the camera yaw', () => {
    const camera = isoCamera();
    const player = { ...cursorPlayer(cursorAt(camera, 0, 1.12, 3)), camera };
    updatePlayFacing({ player, physics: physics(), targets: [] });
    expect(Math.abs(player.facingYaw)).toBeCloseTo(Math.PI);
    expect(player.yaw).toBe(0);
    expect(yawFacing({ x: 1, z: 0 })).toBeCloseTo(-Math.PI / 2);
  });

  it('tells the player to shoot with the cursor instead of capturing the mouse', () => {
    expect(playControlsPrompt(cursorPlayer(null))).toMatch(/toward the cursor\. Right-drag/);
    expect(playControlsPrompt({ ...cursorPlayer(null), iso: { yawOrbit: false } })).not.toMatch(/Right-drag/);
    expect(playControlsPrompt({})).toMatch(/capture the mouse/);
  });
});

describe('shots from the shooter in Play', () => {
  function runtimeWith({ player, camera, target, castPlayRay = () => null }) {
    const runtime = Object.create(GameRuntime.prototype);
    runtime.mode = 'play';
    runtime._playToken = 1;
    runtime.world = { getActor: () => null };
    runtime.player = { ...player, camera };
    runtime.physics = physics({ castPlayRay });
    runtime._equippedWeapon = { range: 200 };
    runtime._npcPlay = { list: () => [target], fire: vi.fn() };
    runtime._applyPlayNpcHit = vi.fn();
    runtime._materialSounds = { playBulletHit: vi.fn() };
    return runtime;
  }

  it('blocks the shot with a wall between the shooter and the NPC', () => {
    const castPlayRay = vi.fn((origin) => (origin.x === 0 && origin.z === 0 ? { distance: 0.5 } : null));
    const runtime = runtimeWith({
      player: crosshair, camera: shoulderCamera(), target: npc('a', 0.4, 0.85, -1.5), castPlayRay,
    });
    runtime._firePlayShot(runtime.player.camera, 0.68);
    expect(runtime._applyPlayNpcHit).not.toHaveBeenCalled();
    expect(runtime._materialSounds.playBulletHit).toHaveBeenCalled();
  });

  it('shoves the NPC along the shot rather than along the camera', () => {
    const camera = isoCamera();
    const target = npc('a', 1.5, 0.85, 0);
    const runtime = runtimeWith({ player: cursorPlayer(cursorAt(camera, 1.5, 0.85, 0)), camera, target });
    runtime._firePlayShot(camera, 0.68);
    expect(runtime._applyPlayNpcHit.mock.calls[0][3].x).toBeGreaterThan(0.8);
  });

  it('fires from the canvas without mouse capture only for cursor aim', () => {
    const canvas = document.createElement('canvas');
    const press = (player, target) => {
      const runtime = Object.create(GameRuntime.prototype);
      Object.assign(runtime, { mode: 'play', canvas, player: { ...player, camera: {} } });
      runtime._firePlayShot = vi.fn();
      runtime._handlePlayFirePointerDown({ type: 'pointerdown', button: 0, target, preventDefault() {} });
      return runtime._firePlayShot.mock.calls.length;
    };
    expect(press(cursorPlayer(null), canvas)).toBe(1);
    expect(press(cursorPlayer(null), document.body)).toBe(0);
    expect(press(crosshair, canvas)).toBe(0);
  });
});

describe('cover in the real physics world', () => {
  /** Floor plus an optional wall 1 m ahead of a player at the origin (metres). */
  async function scene(wall) {
    await ensureRapier();
    const world = new World({ name: 'Cover', schemaVersion: 2 });
    const box = (id, min, max) => {
      const cm = (p) => ({ x: p[0] * 100, y: p[1] * 100, z: p[2] * 100 });
      const brush = createBrushFromBounds({
        kind: 'box', min: cm(min), max: cm(max), gridSize: 25, name: id, operation: 'add',
      });
      brush.id = id;
      world.addActor(brush);
    };
    box('floor', [-8, -0.25, -8], [8, 0, 8]);
    if (wall) box('wall', [wall.minX, 0, -1.25], [wall.maxX, wall.top, -0.75]);
    const real = new PhysicsWorld();
    await real.init();
    real.buildFromWorld(world);
    real.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    real.step(PHYSICS_FIXED_DT);
    return real;
  }

  async function fire({ player, camera, wall }) {
    const real = await scene(wall);
    const runtime = Object.create(GameRuntime.prototype);
    Object.assign(runtime, {
      mode: 'play',
      world: { getActor: () => null },
      player: { ...player, camera },
      physics: real,
      _equippedWeapon: { range: 2000 },
      _npcPlay: { list: () => [npc('a', 0.4, 0.85, -3)] },
      _applyPlayNpcHit: vi.fn(),
      _materialSounds: { playBulletHit: vi.fn() },
    });
    runtime._firePlayShot(camera, 0.68);
    const result = {
      npcHit: runtime._applyPlayNpcHit.mock.calls.length === 1,
      wallHit: runtime._materialSounds.playBulletHit.mock.calls[0]?.[0] || null,
    };
    real.dispose();
    return result;
  }

  const expectCover = (result) => {
    expect(result.npcHit).toBe(false);
    expect(result.wallHit.point.z).toBeCloseTo(-0.75, 1);
  };

  it('first person: a wall above the eye blocks, and a lower one is seen and shot over', async () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
    camera.position.set(0.4, 1.6, 0);
    camera.updateMatrixWorld(true);
    expectCover(await fire({ player: {}, camera, wall: { minX: -2, maxX: 2, top: 2.5 } }));
    expect((await fire({ player: {}, camera, wall: { minX: -2, maxX: 2, top: 1.25 } })).npcHit).toBe(true);
  });

  it('third person: the camera sees around the corner but the shot hits the cover', async () => {
    const camera = shoulderCamera();
    // Ends between the character's centre line and the shoulder camera's line of sight.
    const corner = { minX: -2, maxX: 0.2, top: 2.5 };
    expect((await fire({ player: crosshair, camera, wall: null })).npcHit).toBe(true);
    expectCover(await fire({ player: crosshair, camera, wall: corner }));
  });

  it('isometric: the camera sees over the cover but the shot hits it', async () => {
    const camera = isoCamera();
    const player = cursorPlayer(cursorAt(camera, 0.4, 1.4, -3));
    expect((await fire({ player, camera, wall: null })).npcHit).toBe(true);
    expectCover(await fire({ player, camera, wall: { minX: -2, maxX: 2, top: 1.75 } }));
  });
});

describe('cursor input', () => {
  let input = null;
  afterEach(() => {
    input?.stop();
    input = null;
    document.body.innerHTML = '';
  });

  function start() {
    const canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100 });
    canvas.requestPointerLock = vi.fn();
    document.body.appendChild(canvas);
    input = new PlayInput({ canvas, getGamepads: () => [], pointerLock: false });
    input.start();
    return canvas;
  }

  function pointer(target, type, { button = 0, buttons = 0, x = 200, y = 100, movementX = 0 } = {}) {
    const event = new MouseEvent(type, { bubbles: true, button, buttons, clientX: x, clientY: y });
    Object.defineProperty(event, 'movementX', { value: movementX });
    target.dispatchEvent(event);
  }

  it('tracks the cursor over the canvas and never captures the mouse', () => {
    const canvas = start();
    expect(canvas.style.cursor).toBe('crosshair');
    expect(input.getCursorNdc()).toBeNull();
    pointer(canvas, 'pointermove', { x: 300, y: 50 });
    expect(input.getCursorNdc()).toEqual({ x: 1, y: 1 });
    pointer(document.body, 'pointermove', { x: 0, y: 0 });
    expect(input.getCursorNdc()).toEqual({ x: 1, y: 1 });
    canvas.click();
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    input.stop();
    expect(canvas.style.cursor).toBe('');
  });

  it('turns the camera only while the right button is dragged from the canvas', () => {
    const canvas = start();
    pointer(canvas, 'pointermove', { movementX: 10 });
    expect(input.consumeLookDelta().x).toBeCloseTo(0);
    pointer(canvas, 'pointerdown', { button: 2, buttons: 2 });
    pointer(canvas, 'pointermove', { button: -1, buttons: 2, movementX: 10 });
    expect(input.consumeLookDelta().x).toBeCloseTo(-0.02);
    pointer(canvas, 'pointerup', { button: 2, buttons: 0 });
    pointer(canvas, 'pointermove', { movementX: 10 });
    expect(input.consumeLookDelta().x).toBeCloseTo(0);
  });

  it('keeps the browser menu off the canvas and drops focus so Space stays a jump', () => {
    const canvas = start();
    const button = document.createElement('button');
    document.body.appendChild(button);
    button.focus();
    pointer(canvas, 'pointerdown', { buttons: 1 });
    expect(document.activeElement).toBe(document.body);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    canvas.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });
});

describe('third-person framing', () => {
  function controller({ wallDistance = null, shoulderOffset = 40 } = {}) {
    const pawn = new PlayerPawn({ scene: new THREE.Scene(), fov: 60 });
    const tp = new ThirdPersonController({
      pawn,
      physics: {
        playerBody: {},
        getPlayerPositionMeters: () => ({ x: 0, y: 0.8, z: 0 }),
        // Only the short sideways probe meets the wall; the long boom ray stays clear.
        castRayDistance: (_origin, _dir, max) => (max < 1 ? wallDistance : null),
      },
      input: { start() {}, stop() {}, setLookOptions() {} },
      thirdPerson: { shoulderOffset },
    });
    tp.start();
    tp.camera.updateMatrixWorld(true);
    return tp;
  }

  /** How far the crosshair ray passes to the right of the player's centreline. */
  function crosshairOffset(tp) {
    const origin = tp.camera.getWorldPosition(new THREE.Vector3());
    const dir = tp.camera.getWorldDirection(new THREE.Vector3());
    return origin.addScaledVector(dir, -origin.z / dir.z).x;
  }

  it('puts the crosshair beside the character by the Shoulder Offset', () => {
    expect(crosshairOffset(controller())).toBeCloseTo(0.4);
    expect(crosshairOffset(controller({ shoulderOffset: 0 }))).toBeCloseTo(0);
  });

  it('pulls the view in beside a wall', () => {
    expect(crosshairOffset(controller({ wallDistance: 0.35 }))).toBeCloseTo(0.2);
  });
});
