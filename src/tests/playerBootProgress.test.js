// @vitest-environment jsdom
/**
 * Standalone player loading bar: progress follows assets, the level, the world,
 * that level's meshes, then play. A stuck mesh cannot hold the game closed forever.
 */
import { describe, expect, it } from 'vitest';
import {
  countPendingLevelMeshes,
  levelMeshesReady,
  playerBootProgress,
  waitForLevelMeshes,
  waitForPlayActors,
} from '../player/playerBootProgress.js';
import { createPlayerBootOverlay, PLAYER_START_LABEL } from '../player/playerBootOverlay.js';

describe('player boot progress', () => {
  it('advances through assets, level, world, meshes, then play', () => {
    expect(playerBootProgress({}).label).toBe('Loading assets…');
    expect(playerBootProgress({ assetsReady: true }).label).toBe('Loading level…');
    expect(playerBootProgress({ assetsReady: true, levelReady: true }).label).toBe('Building the level…');
    expect(playerBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
    }).label).toBe('Loading level meshes…');
    expect(playerBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
      meshesReady: true,
    }).label).toBe('Starting…');
    const done = playerBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
      meshesReady: true,
      playReady: true,
    });
    expect(done.ready).toBe(true);
    expect(done.fraction).toBe(1);
  });

  it('counts static-mesh placeholders and pending character meshes', () => {
    const scene = {
      traverse(visit) {
        visit({ userData: { placeholder: true } });
        visit({ userData: { characterPending: true } });
        visit({ userData: {} });
      },
    };
    expect(countPendingLevelMeshes(scene)).toBe(2);
  });

  it('releases a stuck mesh wait after the timeout', async () => {
    let pending = 1;
    const scene = {
      traverse(visit) {
        if (pending) visit({ userData: { placeholder: true } });
      },
    };
    let clock = 0;
    await waitForLevelMeshes(scene, {
      timeoutMs: 20,
      now: () => clock,
      schedule: async () => { clock += 10; },
    });
    expect(clock).toBeGreaterThanOrEqual(20);
    expect(levelMeshesReady({ worldReady: true, pendingMeshes: 1, waitedMs: 20, timeoutMs: 20 })).toBe(true);
  });

  it('waits until play actors exist and their meshes have settled', async () => {
    const runtime = {
      _npcPlay: null,
      _enemyPlay: null,
      sceneView: {
        scene: {
          traverse(visit) {
            if (!runtime._npcPlay) visit({ userData: { characterPending: true } });
          },
        },
      },
    };
    let steps = 0;
    await waitForPlayActors(runtime, {
      timeoutMs: 1000,
      now: () => steps,
      schedule: async () => {
        steps += 1;
        if (steps === 2) {
          runtime._npcPlay = {};
          runtime._enemyPlay = {};
        }
      },
    });
    expect(runtime._npcPlay).toBeTruthy();
    expect(countPendingLevelMeshes(runtime.sceneView.scene)).toBe(0);
  });

  it('updates the loading bar and hides it when boot finishes', () => {
    document.body.innerHTML = `
      <div id="boot">
        <p id="boot-title"></p>
        <p id="boot-label"></p>
        <div id="boot-track" role="progressbar"></div>
        <div id="boot-fill"></div>
      </div>
    `;
    const overlay = createPlayerBootOverlay(document);
    overlay.update(playerBootProgress({ assetsReady: true, levelReady: true }));
    expect(document.getElementById('boot-label').textContent).toBe('Building the level…');
    expect(document.getElementById('boot-track').getAttribute('aria-valuenow')).toBe('40');
    expect(document.getElementById('boot-fill').style.width).toBe('40%');
    overlay.hide();
    expect(document.getElementById('boot').hidden).toBe(true);
  });

  it('asks to start after loading and waits for a click or key', async () => {
    document.body.innerHTML = `
      <div id="boot">
        <p id="boot-title"></p>
        <p id="boot-label"></p>
        <div id="boot-track" role="progressbar"></div>
        <div id="boot-fill"></div>
      </div>
    `;
    const overlay = createPlayerBootOverlay(document);
    overlay.update(playerBootProgress({
      assetsReady: true,
      levelReady: true,
      worldReady: true,
      meshesReady: true,
      playReady: true,
    }));
    overlay.showStart();
    expect(document.getElementById('boot').hidden).toBe(false);
    expect(document.getElementById('boot').dataset.ready).toBe('true');
    expect(document.getElementById('boot-title').textContent).toBe('Ready');
    expect(document.getElementById('boot-label').textContent).toBe(PLAYER_START_LABEL);
    expect(document.getElementById('boot-track').hidden).toBe(true);
    const started = overlay.waitForStart();
    window.dispatchEvent(new Event('pointerdown'));
    await started;
    overlay.hide();
    expect(document.getElementById('boot').hidden).toBe(true);
  });

  it('starts from a key press', async () => {
    document.body.innerHTML = `
      <div id="boot">
        <p id="boot-title"></p>
        <p id="boot-label"></p>
        <div id="boot-track" role="progressbar"></div>
        <div id="boot-fill"></div>
      </div>
    `;
    const overlay = createPlayerBootOverlay(document);
    overlay.showStart();
    const started = overlay.waitForStart();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await started;
    expect(document.getElementById('boot-label').textContent).toBe(PLAYER_START_LABEL);
  });
});
