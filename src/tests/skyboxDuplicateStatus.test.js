// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { World } from '../core/World.js';
import { createEnvironmentActor } from '../editor/environmentFactory.js';
import { useSelectionAndCreation } from '../editor/provider/useSelectionAndCreation.js';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

// Duplicating a Skybox actor while the level already has one is refused. The refusal
// must reach the status bar, because the hook has no other feedback channel.
const REFUSED = 'A Skybox actor already exists in this level, so it was not duplicated.';

function Harness({ deps, onApi }) {
  onApi(useSelectionAndCreation(deps));
  return null;
}

async function mountHook(selectedIds, world) {
  const selection = { current: selectedIds };
  const deps = {
    executeCommand: vi.fn(),
    geometrySelectionRef: { current: null },
    getPrefabDefinition: vi.fn(),
    getPrefabDefinitionSync: vi.fn(),
    gridRef: { current: 25 },
    mode: 'edit',
    rejectIfActiveLayerLocked: () => false,
    rejectSubtractIfTooComplex: () => false,
    reportCutterConvexConflicts: () => false,
    runtimeRef: { current: null },
    selectedRef: selection,
    setGeometrySelectionState: vi.fn(),
    setGridSize: vi.fn(),
    setGridSnap: vi.fn(),
    setSelectedActorIds: vi.fn(),
    setSelectedSurfaceState: vi.fn(),
    setSelectedSurfacesState: vi.fn(),
    setStatus: vi.fn(),
    setTool: vi.fn(),
    syncGeometrySelectionVisual: vi.fn(),
    syncSelectionVisual: vi.fn(),
    takeEditableSelection: () => selection.current,
    world,
    worldRef: { current: world },
  };
  let api = null;
  await mount(createElement(Harness, { deps, onApi: (next) => { api = next; } }));
  return { deps, api: () => api };
}

describe('duplicating a Skybox actor (useSelectionAndCreation)', () => {
  afterEach(async () => { await cleanupMounted(); });

  it('refuses a second Skybox and says so in the status bar', async () => {
    const world = new World();
    const sky = createEnvironmentActor({ envType: 'skybox', name: 'Skybox', skyboxAssetId: 'sky_a' });
    world.addActor(sky);
    const { deps, api } = await mountHook([sky.id], world);

    const copies = api().duplicateSelected();

    expect(copies).toEqual([]);
    expect(deps.executeCommand).not.toHaveBeenCalled();
    expect(deps.setStatus).toHaveBeenCalledWith(REFUSED);
    expect(world.actors.filter((a) => a.getComponent?.('Environment')?.envType === 'skybox')).toHaveLength(1);
  });

  it('duplicates an ordinary actor without a refusal message', async () => {
    const world = new World();
    const decal = createEnvironmentActor({ envType: 'decal', name: 'Decal' });
    world.addActor(decal);
    const { deps, api } = await mountHook([decal.id], world);

    api().duplicateSelected();

    expect(deps.executeCommand).toHaveBeenCalledTimes(1);
    expect(deps.setStatus).not.toHaveBeenCalledWith(REFUSED);
  });
});
