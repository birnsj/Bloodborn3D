import { describe, expect, it } from 'vitest';
import {
  nextSelectedSurfaceAfterActorChange,
  nextSelectedSurfacesAfterActorChange,
  nextSurfaceSelection,
  shouldApplyMaterialToSurface,
  surfacePickKey,
  toolKeepsSurfaceSelection,
} from '../editor/surfaceSelection.js';

describe('surfaceSelection — stale pick guards', () => {
  const surface = { actorId: 'wall_a', surfaceId: 'pz' };
  const world = {
    getActor: (id) => (id === 'wall_a' ? { id } : null),
  };

  it('shouldApplyMaterialToSurface only when Surface tool + live selected actor', () => {
    expect(shouldApplyMaterialToSurface({
      tool: 'surface',
      selectedSurface: surface,
      selectedActorIds: ['wall_a'],
      world,
    })).toBe(true);

    expect(shouldApplyMaterialToSurface({
      tool: 'select',
      selectedSurface: surface,
      selectedActorIds: ['wall_a'],
      world,
    })).toBe(false);

    expect(shouldApplyMaterialToSurface({
      tool: 'surface',
      selectedSurface: surface,
      selectedActorIds: ['other'],
      world,
    })).toBe(false);

    expect(shouldApplyMaterialToSurface({
      tool: 'surface',
      selectedSurface: surface,
      selectedActorIds: ['wall_a'],
      world: { getActor: () => null },
    })).toBe(false);

    expect(shouldApplyMaterialToSurface({
      tool: 'surface',
      selectedSurface: null,
      selectedActorIds: ['wall_a'],
      world,
    })).toBe(false);
  });

  it('nextSelectedSurfaceAfterActorChange clears on deselect / missing actor', () => {
    expect(nextSelectedSurfaceAfterActorChange(surface, ['wall_a'], world)).toBe(surface);
    expect(nextSelectedSurfaceAfterActorChange(surface, [], world)).toBeNull();
    expect(nextSelectedSurfaceAfterActorChange(surface, ['other'], world)).toBeNull();
    expect(nextSelectedSurfaceAfterActorChange(surface, ['wall_a'], { getActor: () => null })).toBeNull();
    expect(nextSelectedSurfaceAfterActorChange(null, ['wall_a'], world)).toBeNull();
  });

  it('toolKeepsSurfaceSelection covers Surface, Align and UV', () => {
    expect(toolKeepsSurfaceSelection('surface')).toBe(true);
    expect(toolKeepsSurfaceSelection('align')).toBe(true);
    expect(toolKeepsSurfaceSelection('uv')).toBe(true);
    expect(toolKeepsSurfaceSelection('select')).toBe(false);
    expect(toolKeepsSurfaceSelection('box')).toBe(false);
  });
});

describe('surfaceSelection — multi-face Shift select', () => {
  const a = { actorId: 'wall_a', surfaceId: 'pz', meshUuid: 'm1' };
  const b = { actorId: 'wall_a', surfaceId: 'px', meshUuid: 'm1' };
  const c = { actorId: 'wall_b', surfaceId: 'pz', meshUuid: 'm2' };
  const world = {
    getActor: (id) => (id === 'wall_a' || id === 'wall_b' ? { id } : null),
  };

  it('surfacePickKey distinguishes meshUuid', () => {
    expect(surfacePickKey(a)).not.toBe(surfacePickKey({ ...a, meshUuid: 'other' }));
    expect(surfacePickKey(a)).toBe(surfacePickKey({ ...a }));
  });

  it('nextSurfaceSelection replaces without additive and toggles with additive', () => {
    expect(nextSurfaceSelection([], a).surfaces).toEqual([a]);
    expect(nextSurfaceSelection([a], b).primary).toEqual(b);
    expect(nextSurfaceSelection([a], b).surfaces).toEqual([b]);

    const added = nextSurfaceSelection([a], b, { additive: true });
    expect(added.surfaces).toEqual([a, b]);
    expect(added.primary).toEqual(b);

    const removed = nextSurfaceSelection([a, b], a, { additive: true });
    expect(removed.surfaces).toEqual([b]);
    expect(removed.primary).toEqual(b);
  });

  it('nextSelectedSurfacesAfterActorChange keeps only live selected actors', () => {
    const list = [a, b, c];
    expect(nextSelectedSurfacesAfterActorChange(list, ['wall_a', 'wall_b'], world)).toEqual(list);
    expect(nextSelectedSurfacesAfterActorChange(list, ['wall_a'], world)).toEqual([a, b]);
    expect(nextSelectedSurfacesAfterActorChange(list, [], world)).toEqual([]);
  });
});
