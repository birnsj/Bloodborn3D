/**
 * Select-tool object RMB dress items (Get/Assign Material & UV).
 */
import { describe, expect, it, vi } from 'vitest';
import { buildObjectTextureMenuItems } from '../editor/viewport/objectTextureMenuItems.js';
import {
  getFaceClipboardMaterialId,
  setFaceClipboardMaterialId,
} from '../editor/faceClipboard.js';

describe('objectTextureMenuItems', () => {
  it('returns no items when there are no structural actors', () => {
    expect(buildObjectTextureMenuItems({ count: 0 })).toEqual([]);
  });

  it('offers Get / Assign Material and Object Texture for a selection', () => {
    setFaceClipboardMaterialId(null);
    const applySelectedMaterialToBrush = vi.fn();
    const items = buildObjectTextureMenuItems({
      count: 2,
      getSelectedActorMaterialId: () => 'mat_a',
      getSelectedActorUv: () => ({ scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      applySelectedMaterialToBrush,
      applySelectedActorUv: vi.fn(),
      openMaterialEditor: vi.fn(),
      setStatus: vi.fn(),
      selectedAsset: { type: 'material', id: 'mat_b' },
    });
    const byId = Object.fromEntries(items.filter(Boolean).map((i) => [i.id, i]));
    expect(byId['object-get-material'].disabled).toBe(false);
    expect(byId['object-assign-material'].label).toBe('Assign Material (2 objects)');
    expect(byId['object-assign-selected-material'].disabled).toBe(false);
    expect(byId['object-texture'].submenu?.length).toBeGreaterThan(0);

    byId['object-get-material'].onSelect();
    expect(getFaceClipboardMaterialId()).toBe('mat_a');
    byId['object-assign-material'].onSelect();
    expect(applySelectedMaterialToBrush).toHaveBeenCalledWith('mat_a');
  });
});
