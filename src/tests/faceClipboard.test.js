import { describe, expect, it, beforeEach } from 'vitest';
import {
  clearFaceClipboard,
  getFaceClipboardMaterialId,
  getFaceClipboardUv,
  setFaceClipboardMaterialId,
  setFaceClipboardUv,
} from '../editor/faceClipboard.js';
import { buildFaceTextureMenuItems } from '../editor/viewport/faceTextureMenuItems.js';

describe('face clipboard', () => {
  beforeEach(() => {
    clearFaceClipboard();
  });

  it('stores and clears material and UV', () => {
    expect(getFaceClipboardMaterialId()).toBeNull();
    expect(getFaceClipboardUv()).toBeNull();
    expect(setFaceClipboardMaterialId('mat_wood')).toBe('mat_wood');
    expect(getFaceClipboardMaterialId()).toBe('mat_wood');
    const uv = setFaceClipboardUv({
      scale: { x: 2, y: 3 },
      offset: { x: 0.1, y: 0.2 },
      rotation: 45,
    });
    expect(uv).toEqual({
      scale: { x: 2, y: 3 },
      offset: { x: 0.1, y: 0.2 },
      rotation: 45,
    });
    expect(getFaceClipboardUv()).toEqual(uv);
    expect(getFaceClipboardUv()).not.toBe(uv);
    clearFaceClipboard();
    expect(getFaceClipboardMaterialId()).toBeNull();
    expect(getFaceClipboardUv()).toBeNull();
  });
});

describe('face Get / Assign menu items', () => {
  beforeEach(() => {
    clearFaceClipboard();
  });

  const faceTarget = { actorId: 'wall', surfaceId: 'pz' };

  it('offers Get/Assign Material and Get/Assign UV', () => {
    const items = buildFaceTextureMenuItems({
      faceTarget,
      getSelectedSurfaceMaterialId: () => 'mat_a',
      getSelectedSurfaceUv: () => ({ scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      assignSelectedSurfaceMaterial: () => {},
      assignSelectedSurfaceUv: () => {},
      setStatus: () => {},
    });
    const labels = items.map((i) => i.label).filter(Boolean);
    expect(labels).toEqual(expect.arrayContaining([
      'Get Material',
      'Assign Material',
      'Get UV',
      'Assign UV',
      'Edit Material',
    ]));
  });

  it('disables Assign until Get has filled the clipboard', () => {
    const items = buildFaceTextureMenuItems({
      faceTarget,
      getSelectedSurfaceMaterialId: () => 'mat_a',
      getSelectedSurfaceUv: () => ({ scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      assignSelectedSurfaceMaterial: () => {},
      assignSelectedSurfaceUv: () => {},
      setStatus: () => {},
    });
    expect(items.find((i) => i.id === 'face-assign-material').disabled).toBe(true);
    expect(items.find((i) => i.id === 'face-assign-uv').disabled).toBe(true);

    items.find((i) => i.id === 'face-get-material').onSelect();
    items.find((i) => i.id === 'face-get-uv').onSelect();

    const after = buildFaceTextureMenuItems({
      faceTarget,
      getSelectedSurfaceMaterialId: () => 'mat_b',
      getSelectedSurfaceUv: () => ({ scale: { x: 2, y: 2 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      assignSelectedSurfaceMaterial: () => {},
      assignSelectedSurfaceUv: () => {},
      setStatus: () => {},
    });
    expect(after.find((i) => i.id === 'face-assign-material').disabled).toBe(false);
    expect(after.find((i) => i.id === 'face-assign-uv').disabled).toBe(false);
  });

  it('Assign Material and Assign UV write to the face target', () => {
    setFaceClipboardMaterialId('mat_copied');
    setFaceClipboardUv({ scale: { x: 4, y: 5 }, offset: { x: 1, y: 2 }, rotation: 90 });
    const assigned = { material: null, uv: null };
    const items = buildFaceTextureMenuItems({
      faceTarget,
      getSelectedSurfaceMaterialId: () => 'mat_other',
      getSelectedSurfaceUv: () => ({ scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      assignSelectedSurfaceMaterial: (id, target) => {
        assigned.material = { id, target };
      },
      assignSelectedSurfaceUv: (uv, target) => {
        assigned.uv = { uv, target };
      },
      setStatus: () => {},
    });
    items.find((i) => i.id === 'face-assign-material').onSelect();
    items.find((i) => i.id === 'face-assign-uv').onSelect();
    expect(assigned.material).toEqual({ id: 'mat_copied', target: faceTarget });
    expect(assigned.uv).toEqual({
      uv: { scale: { x: 4, y: 5 }, offset: { x: 1, y: 2 }, rotation: 90 },
      target: faceTarget,
    });
  });

  it('Assign Material applies to every face in a multi-select set', () => {
    setFaceClipboardMaterialId('mat_copied');
    const targets = [
      { actorId: 'wall', surfaceId: 'pz' },
      { actorId: 'wall', surfaceId: 'px' },
      { actorId: 'floor', surfaceId: 'py' },
    ];
    const assigned = [];
    const items = buildFaceTextureMenuItems({
      faceTarget: targets[0],
      faceTargets: targets,
      getSelectedSurfaceMaterialId: () => 'mat_other',
      assignSelectedSurfaceMaterial: (id, target) => {
        assigned.push({ id, target });
      },
      assignSelectedSurfaceUv: () => {},
      setStatus: () => {},
    });
    expect(items.find((i) => i.id === 'face-assign-material').label).toBe('Assign Material (3 faces)');
    items.find((i) => i.id === 'face-assign-material').onSelect();
    expect(assigned).toEqual([
      { id: 'mat_copied', target: targets[0] },
      { id: 'mat_copied', target: targets[1] },
      { id: 'mat_copied', target: targets[2] },
    ]);
  });
});
