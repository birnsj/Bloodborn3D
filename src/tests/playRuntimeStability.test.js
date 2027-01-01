/** @vitest-environment jsdom */
/**
 * Play runtime stability: enemy locomotion clips, the Start screen hold and input released when the
 * window or mouse capture is lost.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { levelFixturePath, projectRootDir } from './helpers/fixturePaths.js';

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
      this.assetResolver = null;
      this._size = { width: 800, height: 600 };
      this._uiScale = 1;
    }

    syncFromWorld() {}
    syncIncremental() {}
    setEditMode() {}
    setSelection() {}
    setGridSize() {}
    setAssetResolver(resolver) { this.assetResolver = resolver || null; }
    setSize() {}
    render() {}
    dispose() {}
    getRenderQualityId() { return 'high'; }
  }
  return { SceneView: FakeSceneView };
});

// Enemy meshes are GLB files; stand in a one-bone rig so locomotion clips have something to drive.
const rigs = [];
vi.mock('../runtime/play/attachPlayerMesh.js', async () => {
  const THREE = await import('three');
  return {
    attachPlayerMesh: async (pawn) => {
      const root = new THREE.Group();
      const spine = new THREE.Bone();
      spine.name = 'Spine';
      root.add(spine);
      rigs.push({ root, spine });
      pawn.getCharacterMesh = () => root;
      return true;
    },
  };
});

const THREE = await import('three');
const { GameRuntime } = await import('../runtime/GameRuntime.js');
const { PhysicsWorld, PHYSICS_FIXED_DT, ensureRapier } = await import('../runtime/PhysicsWorld.js');
const { createEnemyPlaySystem } = await import('../runtime/play/enemyPlaySystem.js');
const { PlayInput } = await import('../runtime/play/playInput.js');
const { isPlayGameplayFrozen } = await import('../runtime/play/playEncounterRestart.js');
const { createPlayerBootOverlay } = await import('../player/playerBootOverlay.js');
const { deserializeLevel } = await import('../serialization/LevelDeserializer.js');
const { World } = await import('../core/World.js');
const { instantiatePrefab } = await import('../prefabs/prefabOps.js');
const { normalizePrefabDefinition } = await import('../prefabs/PrefabDefinition.js');
const { createDefaultEnemyBlock, ENEMY_PREFAB_ID } = await import('../prefabs/enemyPrefab.js');
const { createDefaultHealthBlock } = await import('../prefabs/healthPrefab.js');
const { playControllerDefinition } = await import('../assets/playControllerAssets.js');

beforeAll(async () => { await ensureRapier(); });

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  rigs.length = 0;
});

const key = (type, code, target = window) => {
  target.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
};

const IDLE_CLIP = {
  id: 'anim_idle',
  name: 'Idle',
  duration: 1,
  tracks: [{ path: 'Spine.position', valueType: 'vector3', times: [0, 1], values: [0, 0, 0, 1, 0, 0] }],
};

async function enemyWithLocomotion(resolveAnimation) {
  const parent = normalizePrefabDefinition({
    id: ENEMY_PREFAB_ID,
    name: 'Enemy',
    health: createDefaultHealthBlock({ health: 100 }),
    enemy: { ...createDefaultEnemyBlock(), characterId: 'char_animated' },
    actors: [{
      id: 'tpl_enemy',
      name: 'Enemy',
      parentId: null,
      transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      components: [],
    }],
    rootTemplateIds: ['tpl_enemy'],
  });
  const world = new World({ name: 'Animated enemy', schemaVersion: 2 });
  instantiatePrefab(parent, world, { getDefinition: () => parent, position: { x: 0, y: 0, z: -400 } });
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
  const system = await createEnemyPlaySystem({
    scene: new THREE.Scene(),
    world,
    physics,
    canvas: document.createElement('canvas'),
    assetResolver: { getPrefabDefinition: async () => parent },
    resolveController: async () => playControllerDefinition('thirdPerson'),
    resolveCharacter: async () => ({
      id: 'char_animated',
      meshAssetId: 'mesh_rig',
      settings: { locomotion: { idleAnimationId: 'anim_idle' } },
    }),
    resolveAnimation,
  });
  const run = (frames) => {
    for (let i = 0; i < frames; i += 1) {
      system.update(PHYSICS_FIXED_DT);
      physics.step(PHYSICS_FIXED_DT);
      system.afterStep(PHYSICS_FIXED_DT);
    }
  };
  return { system, physics, run };
}

describe('enemy locomotion clips', () => {
  it('drives the enemy skeleton at spawn and again after a reset', async () => {
    const { system, physics, run } = await enemyWithLocomotion(async () => IDLE_CLIP);
    run(20);
    expect(rigs[0].spine.position.x).toBeGreaterThan(0);

    await system.resetAll();
    run(20);
    expect(rigs).toHaveLength(2);
    expect(rigs[1].spine.position.x).toBeGreaterThan(0);

    system.dispose();
    physics.dispose();
  });

  it('keeps playing with a static pose and a warning when a clip cannot be loaded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { system, physics, run } = await enemyWithLocomotion(async () => null);
    expect(() => run(5)).not.toThrow();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('[enemy animation] idle'));
    system.dispose();
    physics.dispose();
  });
});

const REGISTRY = JSON.parse(
  readFileSync(path.join(projectRootDir, 'public', 'assets', 'registry.json'), 'utf8'),
);

function diskPrefabResolver() {
  const byId = new Map((REGISTRY.assets || [])
    .filter((row) => row?.kind === 'prefab' && row.id && row.path)
    .map((row) => [row.id, row.path]));
  return {
    async getPrefabDefinition(id) {
      const rel = byId.get(id);
      if (!rel) return null;
      const abs = path.join(projectRootDir, 'public', 'assets', rel);
      return normalizePrefabDefinition(JSON.parse(readFileSync(abs, 'utf8')));
    },
  };
}

describe('Start screen hold', () => {
  it('draws without advancing the game until released', async () => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const runtime = new GameRuntime({ canvas, onModeChange: () => {} });
    runtime.setAssetResolver(diskPrefabResolver());
    runtime.resolveController = (id) => playControllerDefinition(id);
    runtime.setWorld(deserializeLevel(
      JSON.parse(readFileSync(levelFixturePath('combat-test-room.json'), 'utf8')),
    ));
    runtime.setStartHold(true);
    await runtime.play();
    await vi.waitFor(() => expect(runtime._enemyPlay?.list?.()).toHaveLength(2), { timeout: 4000 });

    const step = vi.spyOn(runtime.physics, 'step');
    const enemies = vi.spyOn(runtime._enemyPlay, 'update');
    const render = vi.spyOn(runtime.sceneView, 'render');
    runtime.player.input.keys.add('KeyW');
    runtime.player.input.jumpQueued = true;
    for (let i = 0; i < 10; i += 1) runtime._update(1 / 30);
    expect(step).not.toHaveBeenCalled();
    expect(enemies).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalled();
    expect(isPlayGameplayFrozen(runtime)).toBe(true);

    runtime.setStartHold(false);
    expect(runtime.player.input.keys.size).toBe(0);
    expect(runtime.player.input.jumpQueued).toBe(false);
    runtime._update(1 / 30);
    expect(step).toHaveBeenCalled();
    expect(enemies).toHaveBeenCalled();
    expect(isPlayGameplayFrozen(runtime)).toBe(false);
    runtime.dispose();
  });

  it('does not pass the start key or click on to the game', async () => {
    document.body.innerHTML = '<div id="boot"><p id="boot-title"></p><p id="boot-label"></p></div>';
    const input = new PlayInput({ canvas: document.createElement('canvas'), getGamepads: () => [] });
    input.start();
    const pointer = vi.fn();
    document.addEventListener('pointerdown', pointer, true);
    const overlay = createPlayerBootOverlay(document);
    overlay.showStart();

    let started = overlay.waitForStart();
    key('keydown', 'Space', document.body);
    await started;
    expect(input.jumpQueued).toBe(false);
    expect(input.keys.size).toBe(0);

    started = overlay.waitForStart();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await started;
    expect(pointer).not.toHaveBeenCalled();

    // Afterwards input reaches the game again.
    key('keydown', 'Space', document.body);
    expect(input.jumpQueued).toBe(true);
    document.removeEventListener('pointerdown', pointer, true);
    input.stop();
  });
});

describe('held input is released when its keyup can no longer arrive', () => {
  function heldInput() {
    const canvas = document.createElement('canvas');
    const input = new PlayInput({ canvas, getGamepads: () => [] });
    input.start();
    key('keydown', 'KeyW');
    key('keydown', 'Space');
    input.aimHeld = true;
    return input;
  }

  const expectReleased = (input) => {
    expect(input.keys.size).toBe(0);
    expect(input.jumpQueued).toBe(false);
    expect(input.isAimHeld()).toBe(false);
    expect(input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 400 }).wish.length()).toBe(0);
  };

  it('when the window loses focus', () => {
    const input = heldInput();
    window.dispatchEvent(new Event('blur'));
    expectReleased(input);
    input.stop();
  });

  it('when the tab is hidden', () => {
    const input = heldInput();
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expectReleased(input);
    input.stop();
  });

  it('when mouse capture is lost', () => {
    const input = heldInput();
    document.dispatchEvent(new Event('pointerlockchange'));
    expectReleased(input);
    input.stop();
  });

  it('does not re-fire a gamepad jump that is still held, and stops listening after stop()', () => {
    const pad = { connected: true, axes: [0, 0, 0, 0], buttons: [{ pressed: true }] };
    const input = new PlayInput({ canvas: document.createElement('canvas'), getGamepads: () => [pad] });
    input.start();
    input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 400 });
    expect(input.consumeJump()).toBe(true);
    window.dispatchEvent(new Event('blur'));
    input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 400 });
    expect(input.consumeJump()).toBe(false);

    input.stop();
    input.keys.add('KeyW');
    window.dispatchEvent(new Event('blur'));
    expect(input.keys.size).toBe(1);
  });
});
