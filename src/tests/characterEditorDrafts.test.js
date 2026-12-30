// @vitest-environment jsdom
/**
 * Characters drafts: Don't Save puts the saved Prefab back (and never over a newly selected
 * character), and the Height / Play sliders save once on release instead of on every tick.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const loads = vi.fn();

vi.mock('../io/charactersClient.js', () => ({
  loadCharacterPrefab: (id) => loads(id),
  saveCharacterPrefab: async () => ({ prefab: {} }),
}));
vi.mock('../characters/characterPrefab.js', () => ({
  levelDataFromPrefab: (prefab) => ({ schemaVersion: 2, name: prefab.name, actors: [] }),
  characterPrefabEditState: (prefab) => ({
    level: { schemaVersion: 2, name: prefab.name, actors: [] },
    sockets: [],
  }),
  prefabFromWorld: () => ({}),
}));
vi.mock('../editor/EditorContext.jsx', () => ({ useEditor: () => ({ levelName: 'Level' }) }));

const { useCharacterOwnedMap } = await import('../editor/characters/useCharacterOwnedMap.js');
const { CharacterHeightSlider, CharacterPlayFields } = await import(
  '../editor/characters/CharacterSliderFields.jsx'
);
const { DEFAULT_CHARACTER_PLAY } = await import('../characters/characterSchema.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

beforeEach(() => {
  loads.mockReset();
  loads.mockImplementation(async (id) => ({ prefab: { id: `prefab_${id}`, name: id } }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
});

const render = (element) => act(async () => { root.render(element); });

describe('character Prefab Don\'t Save', () => {
  let map;
  function Probe({ characterId }) {
    map = useCharacterOwnedMap({ characterId });
    return null;
  }
  const rename = () => act(async () => { map.world.name = 'Edited'; map.session.commitTransforms([]); });

  it('is clean at once and reloads the saved Prefab', async () => {
    await render(h(Probe, { characterId: 'hero' }));
    await rename();
    expect(map.session.isDirty()).toBe(true);
    await act(async () => { map.discard(); });
    expect(map.session.isDirty()).toBe(false);
    expect(map.session.world.name).toBe('hero');
  });

  it('does not put the old Prefab over a character selected meanwhile', async () => {
    await render(h(Probe, { characterId: 'hero' }));
    let finishReload;
    loads.mockImplementationOnce(() => new Promise((resolve) => { finishReload = resolve; }));
    await act(async () => { map.discard(); });
    await render(h(Probe, { characterId: 'villain' }));
    await act(async () => { finishReload({ prefab: { id: 'prefab_hero', name: 'hero' } }); });
    expect(map.session.world.name).toBe('villain');
  });
});

/** One tick of a drag: React reads range changes from `input` events. */
async function drag(range, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range, String(value));
    range.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const release = (range) => act(async () => {
  range.dispatchEvent(new Event('pointerup', { bubbles: true }));
});
const slider = (label) => container.querySelector(`input[type="range"][aria-label="${label}"]`);

describe('Character sliders save on release', () => {
  it('saves Height once, with the last dragged value', async () => {
    const onSave = vi.fn(async () => {});
    await render(h(CharacterHeightSlider, { heightMeters: 1.7, onSave }));
    const range = slider('Height (m)');
    await drag(range, 1.8);
    await drag(range, 2.1);
    expect(onSave).not.toHaveBeenCalled();
    expect(range.value).toBe('2.1');
    await release(range);
    expect(onSave.mock.calls).toEqual([[2.1]]);
  });

  it('saves a Play slider once, with the last dragged value', async () => {
    const onSave = vi.fn(async () => {});
    await render(h(CharacterPlayFields, { play: DEFAULT_CHARACTER_PLAY, onSave }));
    const range = slider('Move speed');
    await drag(range, 600);
    await drag(range, 900);
    expect(onSave).not.toHaveBeenCalled();
    expect(range.value).toBe('900');
    await release(range);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].moveSpeed).toBe(900);
  });

  it('saves nothing when released without a change', async () => {
    const onSave = vi.fn(async () => {});
    await render(h(CharacterHeightSlider, { heightMeters: 1.7, onSave }));
    await release(slider('Height (m)'));
    expect(onSave).not.toHaveBeenCalled();
  });
});
