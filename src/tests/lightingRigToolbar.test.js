import { describe, expect, it, vi } from 'vitest';
import { createNewMapWorld } from '../editor/newMapFactory.js';
import {
  buildStarterLightingRigActors,
  LIGHTING_RIG_TAG,
  starterSkyScenePatch,
  worldHasLightingRig,
} from '../editor/starterLightingRig.js';
import { promptAddLightingRig } from '../editor/promptAddLightingRig.js';
import { activateCreationTool } from '../editor/creation/activateCreationTool.js';

describe('lighting rig helpers', () => {
  it('detects seeded Lighting Rig and builds actors without adding', () => {
    const withRig = createNewMapWorld({ name: 'Lit', seedLighting: true });
    expect(worldHasLightingRig(withRig)).toBe(true);

    const bare = createNewMapWorld({ name: 'Bare', seedLighting: false });
    expect(worldHasLightingRig(bare)).toBe(false);

    const { folder, lights } = buildStarterLightingRigActors(bare, { gridSize: 25 });
    expect(folder.tags).toContain(LIGHTING_RIG_TAG);
    expect(lights).toHaveLength(2);
    expect(lights.every((l) => l.parentId === folder.id)).toBe(true);
    expect(bare.getActor(folder.id)).toBeFalsy();
  });

  it('starterSkyScenePatch returns sky after without mutating world', () => {
    const world = createNewMapWorld({ name: 'Bare', seedLighting: false });
    expect(world.scene.backgroundType).toBe('color');
    const { before, after } = starterSkyScenePatch(world);
    expect(before.backgroundType).toBe('color');
    expect(after.backgroundType).toBe('sky');
    expect(world.scene.backgroundType).toBe('color');
  });
});

describe('promptAddLightingRig', () => {
  it('alerts and skips when a Lighting Rig already exists', async () => {
    const world = createNewMapWorld({ name: 'Lit', seedLighting: true });
    const alert = vi.fn(async () => undefined);
    const confirm = vi.fn(async () => true);
    const addStarterLightingRig = vi.fn();
    const result = await promptAddLightingRig({
      world,
      mode: 'edit',
      confirm,
      alert,
      addStarterLightingRig,
    });
    expect(result).toBeNull();
    expect(alert).toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(addStarterLightingRig).not.toHaveBeenCalled();
  });

  it('confirms then calls addStarterLightingRig on a bare map', async () => {
    const world = createNewMapWorld({ name: 'Bare', seedLighting: false });
    const folder = { id: 'rig-folder' };
    const alert = vi.fn();
    const confirm = vi.fn(async () => true);
    const addStarterLightingRig = vi.fn(() => folder);
    const result = await promptAddLightingRig({
      world,
      mode: 'edit',
      gridSize: 50,
      confirm,
      alert,
      addStarterLightingRig,
    });
    expect(result).toBe(folder);
    expect(confirm).toHaveBeenCalled();
    expect(addStarterLightingRig).toHaveBeenCalledWith({ gridSize: 50 });
  });

  it('cancels without adding', async () => {
    const world = createNewMapWorld({ name: 'Bare', seedLighting: false });
    const addStarterLightingRig = vi.fn();
    const result = await promptAddLightingRig({
      world,
      mode: 'edit',
      confirm: async () => false,
      alert: async () => undefined,
      addStarterLightingRig,
    });
    expect(result).toBeNull();
    expect(addStarterLightingRig).not.toHaveBeenCalled();
  });
});

describe('activateCreationTool lightingRig', () => {
  it('routes seedLightingRig through promptAddLightingRig path', () => {
    const addStarterLightingRig = vi.fn();
    const confirm = vi.fn(async () => false);
    const alert = vi.fn();
    const setTool = vi.fn();
    const placeSessionRef = { current: null };
    const world = createNewMapWorld({ name: 'Bare', seedLighting: false });

    activateCreationTool(
      { action: 'command', command: 'seedLightingRig' },
      {
        mode: 'edit',
        world,
        gridSize: 25,
        confirm,
        alert,
        addStarterLightingRig,
        setTool,
        placeSessionRef,
      },
    );

    expect(setTool).not.toHaveBeenCalled();
    expect(placeSessionRef.current).toBeNull();
    expect(confirm).toHaveBeenCalled();
  });
});
