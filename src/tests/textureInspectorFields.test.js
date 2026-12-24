// @vitest-environment jsdom
/**
 * Texture Inspector rows use the editor's standard label-left / control-right layout
 * (bb-field, bb-select, bb-input) and still edit the sampler/transform draft.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanupMounted, fieldControl, mount, setValue } from './helpers/reactTestUtils.js';
vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'texture-inspector-test' }),
}));

import { TextureInspector } from '../editor/assets/TextureInspector.jsx';

afterEach(async () => {
  await cleanupMounted();
});

async function mountInspector(extra = {}) {
  const onDraftChange = vi.fn();
  const view = await mount(createElement(TextureInspector, {
    asset: { id: 'tex_a', path: 'Textures/a.png', meta: {} },
    updateTextureMeta: async () => ({}),
    notify: () => {},
    showPreview: false,
    categorized: true,
    onDraftChange,
    ...extra,
  }));
  const lastDraft = () => onDraftChange.mock.calls.at(-1)[0];
  return { view, lastDraft };
}

describe('TextureInspector field layout', () => {
  it('shows every dropdown as a bb-select inside a bb-field row, with no bare selects', async () => {
    const { view } = await mountInspector();
    const selects = [...view.container.querySelectorAll('select')];
    expect(selects.length).toBe(6);
    for (const select of selects) {
      expect(select.classList.contains('bb-select')).toBe(true);
      expect(select.closest('label.bb-field')).not.toBeNull();
    }
    for (const label of ['Wrap S', 'Wrap T', 'Mag', 'Min', 'Aniso', 'Color', 'Mipmaps',
      'Rep U', 'Rep V', 'Off U', 'Off V', 'Rot °', 'Ctr U', 'Ctr V', 'Flip Y', 'Channel']) {
      expect(fieldControl(view.container, label), label).not.toBeNull();
    }
    for (const input of view.container.querySelectorAll('input[type="number"]')) {
      expect(input.classList.contains('bb-input')).toBe(true);
    }
  });

  it('keeps the Skybox image check box in the bb-field check layout', async () => {
    const { view } = await mountInspector();
    const box = view.container.querySelector('.bb-texture-inspector__sky-image input[type="checkbox"]');
    expect(box).not.toBeNull();
    expect(box.closest('label').classList.contains('bb-field--check')).toBe(true);
  });

  it('still patches the sampler and transform draft from the rows', async () => {
    const { view, lastDraft } = await mountInspector();
    const wrapS = fieldControl(view.container, 'Wrap S', 'select');
    const other = [...wrapS.options].map((o) => o.value).find((v) => v !== wrapS.value);
    await setValue(wrapS, other);
    expect(lastDraft().sampler.wrapS).toBe(other);

    await setValue(fieldControl(view.container, 'Aniso', 'input'), 4);
    expect(lastDraft().sampler.anisotropy).toBe(4);

    await setValue(fieldControl(view.container, 'Rep U', 'input'), 2);
    expect(lastDraft().transform.repeatU).toBe(2);

    await setValue(fieldControl(view.container, 'Channel', 'select'), 'g');
    expect(lastDraft().channelView).toBe('g');
  });
});
