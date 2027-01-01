/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { levelFixturePath, projectRootDir } from './helpers/fixturePaths.js';

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.camera.position.set(6, 5, 8);
      this.camera.lookAt(0, 1.5, 0);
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

const { GameRuntime } = await import('../runtime/GameRuntime.js');
const { deserializeLevel } = await import('../serialization/LevelDeserializer.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');
const { ensureRapier } = await import('../runtime/PhysicsWorld.js');
const { normalizePrefabDefinition } = await import('../prefabs/PrefabDefinition.js');
const { playControllerDefinition } = await import('../assets/playControllerAssets.js');
const { PLAYER_HEALTH_INSTANCE_ID } = await import('../runtime/play/playPlayerPossession.js');

const REGISTRY = JSON.parse(
  readFileSync(path.join(projectRootDir, 'public', 'assets', 'registry.json'), 'utf8'),
);

function diskPrefabResolver() {
  const byId = new Map();
  for (const row of REGISTRY.assets || []) {
    if (row?.kind === 'prefab' && row.id && row.path) byId.set(row.id, row.path);
  }
  return {
    async getPrefabDefinition(id) {
      const rel = byId.get(id);
      if (!rel) return null;
      const abs = path.join(projectRootDir, 'public', 'assets', rel);
      return normalizePrefabDefinition(JSON.parse(readFileSync(abs, 'utf8')));
    },
  };
}

function loadCombatRoom() {
  return deserializeLevel(
    JSON.parse(readFileSync(levelFixturePath('combat-test-room.json'), 'utf8')),
  );
}

async function waitFor(predicate, label, timeoutMs = 4000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const value = predicate();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`timed out waiting for ${label}`);
}

function actorCount(runtime) {
  return runtime.world?.actors?.length ?? 0;
}

function enemyCount(runtime) {
  return runtime._enemyPlay?.list?.()?.length ?? 0;
}

function pawnBodyCount(runtime) {
  return runtime.physics?._pawns?.size ?? 0;
}

describe('Player death and encounter restart', () => {
  let runtime;
  let host;
  let canvas;
  let authoredActorCount;
  let unsavedX;

  beforeEach(async () => {
    await ensureRapier();
    host = document.createElement('div');
    canvas = document.createElement('canvas');
    host.appendChild(canvas);
    document.body.appendChild(host);
    runtime = new GameRuntime({ canvas, onModeChange: () => {} });
    runtime.setAssetResolver(diskPrefabResolver());
    runtime.resolveController = (id) => playControllerDefinition(id);
    const world = loadCombatRoom();
    const marker = world.actors.find((actor) => actor.name && actor.getComponent?.('PlayerSpawn') == null)
      || world.actors[0];
    unsavedX = marker.transform.position.x + 17;
    marker.transform.position.x = unsavedX;
    runtime.setWorld(world);
    authoredActorCount = world.actors.length;
  });

  afterEach(() => {
    runtime?.dispose();
    host?.remove();
    vi.restoreAllMocks();
  });

  async function startPlay() {
    await runtime.play();
    await waitFor(() => runtime.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID)?.currentHealth === 100, 'player health');
    await waitFor(() => enemyCount(runtime) === 2, 'two enemies');
  }

  async function killPlayer() {
    runtime.damagePlayHealth(PLAYER_HEALTH_INSTANCE_ID, 100);
    await waitFor(() => runtime.isPlayerDead(), 'player death');
  }

  async function restartEncounter() {
    await runtime.restartPlay();
    await waitFor(() => runtime.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID)?.currentHealth === 100, 'restored player health');
    await waitFor(() => enemyCount(runtime) === 2, 'two enemies after restart');
  }

  it('kills the Player, freezes gameplay, and restarts from the Play-start snapshot', async () => {
    await startPlay();
    const snapshot = runtime.authoredSnapshot;
    const playStart = serializeLevel(runtime.world);
    const input = runtime.player.input;
    input.keys.add('KeyW');
    input.jumpQueued = true;
    input.reloadQueued = true;

    await killPlayer();
    expect(host.querySelector('[data-testid="play-death-overlay"]')).toBeTruthy();
    expect(runtime._deathOverlay.isVisible()).toBe(true);
    expect(input.keys.size).toBe(0);
    expect(input.jumpQueued).toBe(false);
    expect(runtime.mode).toBe('play');
    expect(runtime.isPlayActive).toBe(true);

    const before = runtime.physics.getPlayerPositionMeters();
    runtime._update(1 / 30);
    const afterDead = runtime.physics.getPlayerPositionMeters();
    expect(afterDead.x).toBeCloseTo(before.x, 4);
    expect(afterDead.z).toBeCloseTo(before.z, 4);

    await restartEncounter();
    expect(runtime.isPlayerDead()).toBe(false);
    expect(runtime.mode).toBe('play');
    expect(runtime.authoredSnapshot).toBe(snapshot);
    expect(actorCount(runtime)).toBe(authoredActorCount);
    expect(enemyCount(runtime)).toBe(2);
    expect(pawnBodyCount(runtime)).toBeGreaterThanOrEqual(3);
    expect(runtime.physics.world).not.toBeNull();
    expect(runtime.physics.playerBody).toBeTruthy();
    expect(runtime.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID).dead).toBe(false);
    expect(runtime._equippedWeaponPlay?.isDrawn?.()).toBe(true);
    expect(serializeLevel(runtime.world).actors.length).toBe(playStart.actors.length);

    const spawn = runtime.physics.getPlayerPositionMeters();
    runtime.player.input.keys.add('KeyW');
    for (let i = 0; i < 12; i += 1) runtime._update(1 / 30);
    const moved = runtime.physics.getPlayerPositionMeters();
    const dist = Math.hypot(moved.x - spawn.x, moved.z - spawn.z);
    expect(dist).toBeGreaterThan(0.05);
  });

  it('survives three consecutive death and restart cycles without duplicating entities', async () => {
    await startPlay();
    const snapshot = runtime.authoredSnapshot;
    for (let cycle = 0; cycle < 3; cycle += 1) {
      await killPlayer();
      expect(runtime._deathOverlay.isVisible()).toBe(true);
      await restartEncounter();
      expect(runtime.isPlayerDead()).toBe(false);
      expect(runtime.authoredSnapshot).toBe(snapshot);
      expect(actorCount(runtime)).toBe(authoredActorCount);
      expect(enemyCount(runtime)).toBe(2);
      expect(pawnBodyCount(runtime)).toBe(3);
      expect(runtime.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID).currentHealth).toBe(100);
    }
  });

  it('ignores a second restart while the first is still initializing', async () => {
    await startPlay();
    await killPlayer();
    const first = runtime.restartPlay();
    const second = runtime.restartPlay();
    await Promise.all([first, second]);
    await waitFor(() => enemyCount(runtime) === 2, 'enemies after concurrent restart');
    expect(runtime.isPlayerDead()).toBe(false);
    expect(actorCount(runtime)).toBe(authoredActorCount);
    expect(enemyCount(runtime)).toBe(2);
    expect(pawnBodyCount(runtime)).toBe(3);
  });

  it('does not let a previous session health object damage the restarted Player', async () => {
    await startPlay();
    const previous = runtime._playerPlayHealth;
    await killPlayer();
    await restartEncounter();
    previous.damage(PLAYER_HEALTH_INSTANCE_ID, 100);
    expect(runtime.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID).currentHealth).toBe(100);
    expect(runtime.isPlayerDead()).toBe(false);
  });

  it('lets Stop after death restore unsaved editor work and leave Play', async () => {
    await startPlay();
    await killPlayer();
    runtime.stop();
    expect(runtime.mode).toBe('edit');
    expect(runtime.isPlayActive).toBe(false);
    expect(runtime.physics.world).toBeNull();
    expect(runtime._deathOverlay).toBeNull();
    const marker = runtime.world.actors.find((actor) => actor.transform.position.x === unsavedX);
    expect(marker).toBeTruthy();
    expect(runtime.authoredSnapshot).toBeNull();
  });

  it('cancels an in-flight restart when Stop arrives', async () => {
    await startPlay();
    await killPlayer();
    const pending = runtime.restartPlay();
    runtime.stop();
    await pending;
    expect(runtime.mode).toBe('edit');
    expect(runtime.isPlayActive).toBe(false);
    expect(runtime.physics.world).toBeNull();
    const marker = runtime.world.actors.find((actor) => actor.transform.position.x === unsavedX);
    expect(marker).toBeTruthy();
  });
});
