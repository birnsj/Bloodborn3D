// @vitest-environment jsdom
/**
 * Asset dropdowns show the Content Browser thumbnail on the closed control and in the open list.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { AssetSelect } from '../editor/assets/AssetSelect.jsx';

vi.mock('../editor/details/MaterialDefinitionEditor.jsx', () => ({
  MaterialDefinitionEditor: () => null,
}));

vi.mock('../editor/assets/hdrThumbnail.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    peekHdrThumbnail: () => null,
    loadHdrThumbnail: vi.fn(async (url) => (
      actual.isHdrThumbnailUrl(url) ? 'data:image/png;base64,hdrpreview' : null
    )),
  };
});

const { BrushMaterialDetailsSection } = await import('../editor/details/BrushMaterialDetailsSection.jsx');
const { BrushComponent } = await import('../components/BrushComponent.js');
import {
  cleanupMounted,
  click,
  fieldControl,
  mount,
  setValue,
} from './helpers/reactTestUtils.js';

afterEach(async () => {
  await cleanupMounted();
  document.body.querySelectorAll('.bb-asset-select__menu').forEach((el) => el.remove());
});

const MATERIALS = [
  {
    id: 'mat_stone',
    name: 'Stone',
    kind: 'material',
    preview: { kind: 'image', url: '/assets/previews/stone.png' },
  },
  {
    id: 'mat_wood',
    name: 'Wood',
    kind: 'material',
    preview: { kind: 'swatch', color: '#8a5a2b', secondary: '#2a3038' },
  },
];

describe('AssetSelect thumbnails', () => {
  it('shows the chosen asset thumbnail on the closed control and in the list', async () => {
    const onChange = vi.fn();
    const { container } = await mount(h('label', { className: 'bb-field' }, [
      h('span', { className: 'bb-field__label', key: 'label' }, 'Material'),
      h(AssetSelect, {
        key: 'select',
        value: 'mat_stone',
        assets: MATERIALS,
        leading: [{ value: '', label: '(fallback color)' }],
        onChange,
      }),
    ]));

    const trigger = container.querySelector('.bb-asset-select__trigger');
    expect(trigger.querySelector('img')?.getAttribute('src')).toBe('/assets/previews/stone.png');
    expect(trigger.textContent).toContain('Stone');

    await click(trigger);
    const menu = document.body.querySelector('.bb-asset-select__menu');
    expect(menu).toBeTruthy();
    const options = [...menu.querySelectorAll('[role="option"]')];
    expect(options.some((opt) => opt.querySelector('img')?.getAttribute('src') === '/assets/previews/stone.png')).toBe(true);
    expect(options.some((opt) => opt.querySelector('.bb-asset-thumb--swatch'))).toBe(true);

    const wood = options.find((opt) => opt.textContent.includes('Wood'));
    await click(wood);
    expect(onChange).toHaveBeenCalledWith('mat_wood');
    expect(document.body.querySelector('.bb-asset-select__menu')).toBeNull();
  });

  it('scrolls the current choice into view when the list opens', async () => {
    const assets = Array.from({ length: 24 }, (_, index) => ({
      id: `mat_${index}`,
      name: `Material ${index}`,
      kind: 'material',
    }));
    let revealed = '';
    const proto = HTMLElement.prototype;
    const original = proto.scrollIntoView;
    proto.scrollIntoView = function scrollIntoView() {
      revealed = this.textContent || '';
    };
    try {
      const { container } = await mount(h(AssetSelect, {
        value: 'mat_23',
        assets,
        onChange: vi.fn(),
      }));
      await click(container.querySelector('.bb-asset-select__trigger'));
      await vi.waitFor(() => {
        expect(revealed).toContain('Material 23');
      });
      const menu = document.body.querySelector('.bb-asset-select__menu');
      expect(menu.style.maxHeight).toMatch(/px$/);
    } finally {
      proto.scrollIntoView = original;
    }
  });

  it('keeps a native select so Details edits still go through the Material field', async () => {
    const updateSelectedBrush = vi.fn();
    const selectAsset = vi.fn();
    const { container } = await mount(h(BrushMaterialDetailsSection, {
      brush: new BrushComponent({ materialId: 'mat_stone' }),
      disabled: false,
      materials: MATERIALS,
      selectAsset,
      updateSelectedBrush,
    }));

    const select = fieldControl(container, 'Material');
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect(container.querySelector('.bb-asset-select__trigger img')).toBeTruthy();
    await setValue(select, 'mat_wood');
    expect(updateSelectedBrush).toHaveBeenCalledWith({ materialId: 'mat_wood', faceMaterials: null });
    expect(selectAsset).toHaveBeenCalledWith('mat_wood');
  });

  it('shows a decoded preview for HDR environment maps instead of the .hdr file', async () => {
    const hdr = {
      id: 'tex_studio',
      name: 'Studio',
      kind: 'texture',
      preview: { kind: 'image', url: '/assets/Engine Content/Environments/tex_batch1_studio.hdr' },
    };
    const { container } = await mount(h(AssetSelect, {
      value: 'tex_studio',
      assets: [hdr, ...MATERIALS],
      onChange: vi.fn(),
    }));

    const trigger = container.querySelector('.bb-asset-select__trigger');
    expect([...container.querySelectorAll('img')].some((img) => (img.getAttribute('src') || '').includes('.hdr'))).toBe(false);
    await vi.waitFor(() => {
      expect(trigger.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,hdrpreview');
    });

    await click(trigger);
    const menu = document.body.querySelector('.bb-asset-select__menu');
    await vi.waitFor(() => {
      const srcs = [...menu.querySelectorAll('img')].map((img) => img.getAttribute('src') || '');
      expect(srcs.some((src) => src.startsWith('data:image/png'))).toBe(true);
      expect(srcs.some((src) => src.includes('.hdr'))).toBe(false);
    });
    expect([...menu.querySelectorAll('img')].some((img) => img.getAttribute('src') === '/assets/previews/stone.png')).toBe(true);
  });
});
