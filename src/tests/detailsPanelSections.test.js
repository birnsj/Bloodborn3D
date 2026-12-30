// @vitest-environment jsdom
/**
 * Details panel sections: each section is a props-driven component, so these tests render it
 * with spy callbacks and check that what the user sees and clicks reaches the right editor
 * action with the right arguments. Guards the DetailsPanel split against wiring mistakes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import {
  axisInputs,
  buttonByText,
  cleanupMounted,
  click,
  fieldControl,
  mount,
  openSection,
  setValue,
} from './helpers/reactTestUtils.js';

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

vi.mock('../editor/details/MaterialDefinitionEditor.jsx', () => ({
  MaterialDefinitionEditor: ({ materialId }) => (
    h('div', { 'data-testid': 'material-editor', 'data-material-id': materialId })
  ),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({ levelName: 'details-panel-sections' }),
}));

const { Actor } = await import('../core/Actor.js');
const { Transform } = await import('../core/Transform.js');
const { World } = await import('../core/World.js');
const { BrushComponent } = await import('../components/BrushComponent.js');
const { RampComponent } = await import('../components/RampComponent.js');
const { StairComponent } = await import('../components/StairComponent.js');
const { ColumnComponent } = await import('../components/ColumnComponent.js');
const { CurvedWallComponent } = await import('../components/CurvedWallComponent.js');
const { ArchComponent } = await import('../components/ArchComponent.js');
const { HierarchyDetailsSection } = await import('../editor/details/HierarchyDetailsSection.jsx');
const { OpeningsDetailsSection } = await import('../editor/details/OpeningsDetailsSection.jsx');
const { BrushDetailsSection } = await import('../editor/details/BrushDetailsSection.jsx');
const { BrushMaterialDetailsSection } = await import('../editor/details/BrushMaterialDetailsSection.jsx');
const { SelectedSurfaceDetailsSection } = await import('../editor/details/SelectedSurfaceDetailsSection.jsx');
const { PrefabDetailsSection } = await import('../editor/details/PrefabDetailsSection.jsx');
const { PivotDetailsSection } = await import('../editor/details/PivotDetailsSection.jsx');
const { TransformDetailsSection } = await import('../editor/details/TransformDetailsSection.jsx');
const { WallJoinDetailsSection } = await import('../editor/details/WallJoinDetailsSection.jsx');
const { RampDetailsSection } = await import('../editor/details/RampDetailsSection.jsx');
const { StairDetailsSection } = await import('../editor/details/StairDetailsSection.jsx');
const { ColumnDetailsSection } = await import('../editor/details/ColumnDetailsSection.jsx');
const { CurvedWallDetailsSection } = await import('../editor/details/CurvedWallDetailsSection.jsx');
const { ArchDetailsSection } = await import('../editor/details/ArchDetailsSection.jsx');

const MATERIALS = [
  { id: 'mat_a', name: 'Stone' },
  { id: 'mat_b', name: 'Wood' },
];

function brushActor(id, brushOptions = {}, { name = id, extra = [] } = {}) {
  return new Actor({
    id,
    name,
    transform: new Transform({ position: { x: 10, y: 20, z: 30 } }),
    components: [new BrushComponent({ id: `comp_${id}`, size: { x: 200, y: 100, z: 50 }, ...brushOptions }), ...extra],
  });
}

beforeEach(() => { localStorage.clear(); });
afterEach(async () => { await cleanupMounted(); });

describe('Hierarchy section', () => {
  function setup(overrides = {}) {
    const world = new World({ name: 'T', schemaVersion: 2 });
    const selected = brushActor('sel', {}, { name: 'Selected' });
    const other = brushActor('other', {}, { name: 'Other' });
    world.addActor(selected);
    world.addActor(other);
    const props = {
      selectedActor: selected,
      selectedActorIds: ['sel'],
      world,
      disabled: false,
      reparentSelected: vi.fn(),
      setSelectedActorFlags: vi.fn(),
      assignSelectedToAuthoringLayer: vi.fn(),
      createCell: vi.fn(),
      assignSelectedToCell: vi.fn(),
      prompt: vi.fn(async () => 'Room A'),
      ...overrides,
    };
    return props;
  }

  it('lists every other actor as a parent choice but not the selection itself', async () => {
    const { container } = await mount(h(HierarchyDetailsSection, setup()));
    const options = [...fieldControl(container, 'Parent').options].map((o) => o.textContent.trim());
    expect(options).toEqual(['(world root)', 'Other']);
  });

  it('shows a socket parent and lists sockets as parent choices', async () => {
    const props = setup();
    props.world.sockets = [{
      id: 'sock_grip',
      name: 'Grip',
      parentId: 'other',
      position: { x: 80, y: 50, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }];
    props.selectedActor.parentId = 'sock_grip';
    const { container } = await mount(h(HierarchyDetailsSection, props));
    const parent = fieldControl(container, 'Parent');
    const options = [...parent.options].map((o) => ({ value: o.value, label: o.textContent.trim() }));
    expect(parent.value).toBe('sock_grip');
    expect(options).toEqual([
      { value: '', label: '(world root)' },
      { value: 'other', label: 'Other' },
      { value: 'sock_grip', label: 'Grip' },
    ]);
    await setValue(parent, 'sock_grip');
    expect(props.reparentSelected).toHaveBeenLastCalledWith('sock_grip');
  });

  it('reparents to the chosen actor, and to null for world root', async () => {
    const props = setup();
    const { container } = await mount(h(HierarchyDetailsSection, props));
    await setValue(fieldControl(container, 'Parent'), 'other');
    expect(props.reparentSelected).toHaveBeenLastCalledWith('other');
    await setValue(fieldControl(container, 'Parent'), '');
    expect(props.reparentSelected).toHaveBeenLastCalledWith(null);
  });

  it('Visible and Locked checkboxes send their own flag only', async () => {
    const props = setup();
    const { container } = await mount(h(HierarchyDetailsSection, props));
    expect(fieldControl(container, 'Visible').checked).toBe(true);
    expect(fieldControl(container, 'Locked').checked).toBe(false);
    await click(fieldControl(container, 'Visible'));
    expect(props.setSelectedActorFlags).toHaveBeenLastCalledWith({ visible: false });
    await click(fieldControl(container, 'Locked'));
    expect(props.setSelectedActorFlags).toHaveBeenLastCalledWith({ locked: true });
  });

  it('New Folder asks for a name then calls createCell; "Add to Folder" appears only for a folder with a multi-selection', async () => {
    const plain = setup({ selectedActorIds: ['sel', 'other'] });
    const first = await mount(h(HierarchyDetailsSection, plain));
    await click(buttonByText(first.container, 'New Folder'));
    expect(plain.prompt).toHaveBeenCalledWith('Folder name', { title: 'New Folder', initialValue: 'Folder' });
    expect(plain.createCell).toHaveBeenCalledWith('Room A', undefined);
    expect(buttonByText(first.container, 'Add to Folder')).toBeNull();

    const cancelled = setup({ selectedActorIds: ['sel'], prompt: vi.fn(async () => null) });
    const cancelledMount = await mount(h(HierarchyDetailsSection, cancelled));
    await click(buttonByText(cancelledMount.container, 'New Folder'));
    expect(cancelled.createCell).not.toHaveBeenCalled();

    const cellProps = setup({ selectedActorIds: ['sel', 'other'] });
    cellProps.selectedActor = {
      id: 'cell1',
      name: 'Cell',
      getComponent: (type) => (type === 'Cell' ? {} : null),
    };
    const second = await mount(h(HierarchyDetailsSection, cellProps));
    await click(buttonByText(second.container, 'Add to Folder'));
    expect(cellProps.assignSelectedToCell).toHaveBeenCalledWith('cell1');

    const single = setup({ selectedActorIds: ['cell1'] });
    single.selectedActor = cellProps.selectedActor;
    const third = await mount(h(HierarchyDetailsSection, single));
    expect(buttonByText(third.container, 'Add to Folder')).toBeNull();
  });

  it('assigns an authoring layer, and disables the picker when the level has none', async () => {
    const props = setup();
    props.world.authoringLayers = {
      activeLayerId: 'l1',
      layers: [{ id: 'l1', name: 'Ground' }, { id: 'l2', name: 'Upper' }],
    };
    const { container } = await mount(h(HierarchyDetailsSection, props));
    const select = fieldControl(container, 'Authoring Layer');
    expect(select.value).toBe('l1');
    await setValue(select, 'l2');
    expect(props.assignSelectedToAuthoringLayer).toHaveBeenCalledWith('l2');

    const empty = setup();
    empty.world.authoringLayers = { layers: [] };
    const second = await mount(h(HierarchyDetailsSection, empty));
    expect(fieldControl(second.container, 'Authoring Layer').disabled).toBe(true);
  });

  it('disables every control during Play mode', async () => {
    const { container } = await mount(h(HierarchyDetailsSection, setup({ disabled: true })));
    expect(fieldControl(container, 'Parent').disabled).toBe(true);
    expect(fieldControl(container, 'Visible').disabled).toBe(true);
    expect(buttonByText(container, 'New Folder').disabled).toBe(true);
  });
});

describe('Openings section', () => {
  const door = {
    id: 'o_door', type: 'door', profile: 'rect', offset: 0, bottom: 0, width: 120, height: 220,
  };
  const arch = {
    id: 'o_arch', type: 'door', profile: 'roman', offset: 50, bottom: 0, width: 120, height: 280, rise: 60, curveResolution: 16,
  };

  function setup(openings, overrides = {}) {
    return {
      brush: { openings },
      disabled: false,
      gridSize: 25,
      addBrushOpening: vi.fn(),
      updateBrushOpening: vi.fn(),
      removeBrushOpening: vi.fn(),
      ...overrides,
    };
  }

  it('shows the empty hint and the four Add buttons call addBrushOpening with their kind', async () => {
    const props = setup([]);
    const { container } = await mount(h(OpeningsDetailsSection, props));
    expect(container.textContent).toContain('No openings.');
    await click(buttonByText(container, 'Add Door'));
    await click(buttonByText(container, 'Add Window'));
    await click(buttonByText(container, 'Add Roman Arch'));
    await click(buttonByText(container, 'Add Gothic Arch'));
    expect(props.addBrushOpening.mock.calls.map((c) => c[0]))
      .toEqual(['door', 'window', 'arch-roman', 'arch-gothic']);
  });

  it('rectangular openings hide the arch-only fields; arched openings show them', async () => {
    const rect = await mount(h(OpeningsDetailsSection, setup([door])));
    expect(fieldControl(rect.container, 'Arch Rise')).toBeNull();
    expect(fieldControl(rect.container, 'Curve Segments')).toBeNull();
    const arched = await mount(h(OpeningsDetailsSection, setup([arch])));
    expect(fieldControl(arched.container, 'Arch Rise')).not.toBeNull();
    expect(fieldControl(arched.container, 'Curve Segments')).not.toBeNull();
  });

  it('edits go to the right opening id', async () => {
    const props = setup([door, arch]);
    const { container } = await mount(h(OpeningsDetailsSection, props));
    const cards = [...container.querySelectorAll('.bb-opening-card')];
    expect(cards).toHaveLength(2);
    await setValue(fieldControl(cards[0], 'Type'), 'window');
    expect(props.updateBrushOpening).toHaveBeenLastCalledWith('o_door', { type: 'window' });
    await setValue(fieldControl(cards[0], 'Width'), '150');
    expect(props.updateBrushOpening).toHaveBeenLastCalledWith('o_door', { width: 150 });
    await setValue(fieldControl(cards[1], 'Offset'), '75');
    expect(props.updateBrushOpening).toHaveBeenLastCalledWith('o_arch', { offset: 75 });
    await click(buttonByText(cards[1], 'Remove'));
    expect(props.removeBrushOpening).toHaveBeenCalledWith('o_arch');
  });

  it('switching profile gives arches a default rise and flattens rectangles to rise 0', async () => {
    const props = setup([door, arch]);
    const { container } = await mount(h(OpeningsDetailsSection, props));
    const cards = [...container.querySelectorAll('.bb-opening-card')];
    await setValue(fieldControl(cards[0], 'Profile'), 'gothic');
    expect(props.updateBrushOpening).toHaveBeenLastCalledWith('o_door', { profile: 'gothic', rise: 60 });
    await setValue(fieldControl(cards[1], 'Profile'), 'rect');
    expect(props.updateBrushOpening).toHaveBeenLastCalledWith('o_arch', { profile: 'rect', rise: 0 });
  });
});

describe('Brush section', () => {
  function setup(brushOptions = {}, overrides = {}) {
    const world = new World({ name: 'T', schemaVersion: 2 });
    const actor = brushActor('b1', brushOptions);
    world.addActor(actor);
    return {
      brush: actor.getComponent('Brush'),
      selectedActor: actor,
      world,
      disabled: false,
      gridSize: 25,
      updateSelectedBrush: vi.fn(),
      convertSelectedToConvexBrush: vi.fn(),
      ...overrides,
    };
  }

  it('changing Operation sends the new operation', async () => {
    const props = setup();
    const { container } = await mount(h(BrushDetailsSection, props));
    await setValue(fieldControl(container, 'Operation'), 'subtract');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ operation: 'subtract' });
  });

  it('dimension inputs send a partial size for the edited axis only', async () => {
    const props = setup();
    const { container } = await mount(h(BrushDetailsSection, props));
    const [x, y, z] = axisInputs(container, 'Dimensions');
    expect([x.value, y.value, z.value]).toEqual(['200', '100', '50']);
    await setValue(y, '125');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ size: { y: 125 } });
  });

  it('Collidable toggles, and is locked off for subtractive brushes', async () => {
    const props = setup();
    const { container } = await mount(h(BrushDetailsSection, props));
    await click(fieldControl(container, 'Collidable'));
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ collidable: false });

    const cutter = await mount(h(BrushDetailsSection, setup({ operation: 'subtract' })));
    const box = fieldControl(cutter.container, 'Collidable');
    expect(box.disabled).toBe(true);
    expect(box.checked).toBe(false);
    expect(cutter.container.textContent).toContain('Subtractive brushes carve');
    expect(buttonByText(cutter.container, 'Convert to Convex Brush')).toBeNull();
  });

  it('Convert to Convex Brush runs for an eligible brush and is disabled in Play mode', async () => {
    const props = setup();
    const { container } = await mount(h(BrushDetailsSection, props));
    const convert = buttonByText(container, 'Convert to Convex Brush');
    expect(convert.disabled).toBe(false);
    await click(convert);
    expect(props.convertSelectedToConvexBrush).toHaveBeenCalledTimes(1);

    const play = await mount(h(BrushDetailsSection, setup({}, { disabled: true })));
    expect(buttonByText(play.container, 'Convert to Convex Brush').disabled).toBe(true);
  });
});

describe('Brush material section', () => {
  function setup(overrides = {}) {
    return {
      brush: new BrushComponent({ materialId: 'mat_a' }),
      convexBrush: null,
      disabled: false,
      materials: MATERIALS,
      selectedAsset: null,
      selectAsset: vi.fn(),
      updateSelectedBrush: vi.fn(),
      updateSelectedConvexBrush: vi.fn(),
      getMaterialDefinition: vi.fn(),
      saveMaterialDefinition: vi.fn(),
      ...overrides,
    };
  }

  it('choosing a material updates the brush and selects it in the library', async () => {
    const props = setup();
    const { container } = await mount(h(BrushMaterialDetailsSection, props));
    await setValue(fieldControl(container, 'Material'), 'mat_b');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ materialId: 'mat_b', faceMaterials: null });
    expect(props.selectAsset).toHaveBeenCalledWith('mat_b');
  });

  it('choosing "(fallback color)" clears the material without selecting an asset', async () => {
    const props = setup();
    const { container } = await mount(h(BrushMaterialDetailsSection, props));
    await setValue(fieldControl(container, 'Material'), '');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ materialId: null, faceMaterials: null });
    expect(props.selectAsset).not.toHaveBeenCalled();
  });

  it('convex brushes route edits to the convex updater and list their own faces', async () => {
    const convexBrush = {
      materialId: null,
      uv: { scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 },
      faceMaterials: null,
      geometry: { faces: [{ id: 'f_a' }, { id: 'f_b' }, { id: 'f_c' }] },
    };
    const props = setup({ brush: null, convexBrush });
    const { container } = await mount(h(BrushMaterialDetailsSection, props));
    expect(fieldControl(container, 'f_a')).not.toBeNull();
    expect(fieldControl(container, 'f_c')).not.toBeNull();
    expect(fieldControl(container, 'f_d')).toBeNull();
    await setValue(fieldControl(container, 'Material'), 'mat_a');
    expect(props.updateSelectedConvexBrush).toHaveBeenLastCalledWith({ materialId: 'mat_a', faceMaterials: null });
    expect(props.updateSelectedBrush).not.toHaveBeenCalled();
  });

  it('offers "Assign selected" only when the selected library material differs', async () => {
    const same = await mount(h(BrushMaterialDetailsSection, setup({
      selectedAsset: { type: 'material', id: 'mat_a', name: 'Stone' },
    })));
    expect(same.container.textContent).not.toContain('Assign selected');

    const props = setup({ selectedAsset: { type: 'material', id: 'mat_b', name: 'Wood' } });
    const other = await mount(h(BrushMaterialDetailsSection, props));
    await click(buttonByText(other.container, 'Assign selected: Wood'));
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ materialId: 'mat_b', faceMaterials: null });

    const texture = await mount(h(BrushMaterialDetailsSection, setup({
      selectedAsset: { type: 'texture', id: 'tex_1', name: 'Tex' },
    })));
    expect(texture.container.textContent).not.toContain('Assign selected');
  });

  it('sets and removes per-face overrides, collapsing an empty map to null', async () => {
    const props = setup();
    const { container } = await mount(h(BrushMaterialDetailsSection, props));
    await setValue(fieldControl(container, 'px'), 'mat_b');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ faceMaterials: { px: 'mat_b' } });

    const withOverride = setup({ brush: new BrushComponent({ materialId: 'mat_a', faceMaterials: { px: 'mat_b' } }) });
    const second = await mount(h(BrushMaterialDetailsSection, withOverride));
    await setValue(fieldControl(second.container, 'px'), '');
    expect(withOverride.updateSelectedBrush).toHaveBeenLastCalledWith({ faceMaterials: null });
  });

  it('keeps the UV object intact when one UV value changes', async () => {
    const props = setup({
      brush: new BrushComponent({
        materialId: 'mat_a',
        uv: { scale: { x: 2, y: 3 }, offset: { x: 0, y: 0 }, rotation: 0 },
      }),
    });
    const { container } = await mount(h(BrushMaterialDetailsSection, props));
    const scaleU = container.querySelectorAll('.bb-axis-row')[0].querySelector('input');
    await setValue(scaleU, '4');
    const patch = props.updateSelectedBrush.mock.calls.at(-1)[0];
    expect(patch.uv.scale).toEqual({ x: 4, y: 3 });
  });

  it('shows the material definition editor only while a material is assigned', async () => {
    const withMat = await mount(h(BrushMaterialDetailsSection, setup()));
    expect(withMat.container.querySelector('[data-testid="material-editor"]').dataset.materialId).toBe('mat_a');
    const without = await mount(h(BrushMaterialDetailsSection, setup({ brush: new BrushComponent({ materialId: null }) })));
    expect(without.container.querySelector('[data-testid="material-editor"]')).toBeNull();
  });
});

describe('Selected surface section', () => {
  function setup(surfaceComp = { faceMaterials: {}, faceUVs: {}, materialId: 'mat_a' }, overrides = {}) {
    return {
      selectedSurface: { actorId: 'a1', surfaceId: 'pz' },
      surfaceComp,
      alignReferenceSurface: null,
      tool: 'surface',
      disabled: false,
      materials: MATERIALS,
      assignSelectedSurfaceMaterial: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      setSelectedSurface: vi.fn(),
      getMaterialDefinition: vi.fn(async (id) => ({
        id,
        name: id === 'mat_b' ? 'Metal B' : 'Actor Mat',
        reflective: id === 'mat_b',
        envMapIntensity: 1.5,
      })),
      saveMaterialDefinition: vi.fn(async (_id, payload) => payload),
      ...overrides,
    };
  }

  it('names the surface and the active tool', async () => {
    const { container } = await mount(h(SelectedSurfaceDetailsSection, setup()));
    expect(container.querySelector('code').textContent).toBe('pz');
    expect(container.textContent).toContain('Surface Selection mode');
    const align = await mount(h(SelectedSurfaceDetailsSection, setup(undefined, { tool: 'align' })));
    expect(align.container.textContent).toContain('Align to Neighbor');
  });

  it('assigns a material, or null for "(actor material)"', async () => {
    const props = setup();
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    await setValue(fieldControl(container, 'Surface material'), 'mat_b');
    expect(props.assignSelectedSurfaceMaterial).toHaveBeenLastCalledWith('mat_b');
    await setValue(fieldControl(container, 'Surface material'), '');
    expect(props.assignSelectedSurfaceMaterial).toHaveBeenLastCalledWith(null);
  });

  it('UV edits keep the other half of the pair', async () => {
    const props = setup({
      faceMaterials: {},
      faceUVs: { pz: { scale: { x: 2, y: 3 }, offset: { x: 0.5, y: 0.25 }, rotation: 10 } },
    });
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    await setValue(fieldControl(container, 'Scale U', 'input'), '5');
    expect(props.assignSelectedSurfaceUv).toHaveBeenLastCalledWith({ scale: { x: 5, y: 3 } });
    await setValue(fieldControl(container, 'Scale V', 'input'), '6');
    expect(props.assignSelectedSurfaceUv).toHaveBeenLastCalledWith({ scale: { x: 2, y: 6 } });
    await setValue(fieldControl(container, 'Offset V', 'input'), '1');
    expect(props.assignSelectedSurfaceUv).toHaveBeenLastCalledWith({ offset: { x: 0.5, y: 1 } });
    await setValue(fieldControl(container, 'Rotation (°)', 'input'), '90');
    expect(props.assignSelectedSurfaceUv).toHaveBeenLastCalledWith({ rotation: 90 });
  });

  it('Reset Surface UV is available only when the face has its own UV', async () => {
    const inherited = await mount(h(SelectedSurfaceDetailsSection, setup()));
    expect(buttonByText(inherited.container, 'Reset Surface UV').disabled).toBe(true);
    expect(inherited.container.textContent).toContain('(inherited defaults)');

    const props = setup({
      faceMaterials: {},
      faceUVs: { pz: { scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 } },
    });
    const own = await mount(h(SelectedSurfaceDetailsSection, props));
    await click(buttonByText(own.container, 'Reset Surface UV'));
    expect(props.resetSelectedSurfaceUv).toHaveBeenCalledTimes(1);
  });

  it('Clear surface selection clears it', async () => {
    const props = setup();
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    await click(buttonByText(container, 'Clear surface selection'));
    expect(props.setSelectedSurface).toHaveBeenCalledWith(null);
  });

  it('does not edit Reflection from the actor material fallback', async () => {
    const props = setup();
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    await flushMicrotasks();
    expect(props.getMaterialDefinition).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Reflection');
    expect(container.textContent).toContain(
      'Assign a surface material above to edit Reflection for this face only.',
    );
  });

  it('Reflective uses the face material override when set', async () => {
    const props = setup({
      materialId: 'mat_a',
      faceMaterials: { pz: 'mat_b' },
      faceUVs: {},
    });
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    await flushMicrotasks();
    expect(props.getMaterialDefinition).toHaveBeenCalledWith('mat_b');
    expect(container.textContent).toContain('Face material: Metal B');
    expect(container.textContent).toContain('Env Map Intensity');
    expect(container.textContent).not.toContain('Planar Mix');
    expect(container.textContent).toContain('Reflect this surface');
    expect(container.textContent).toContain('Roughness');
    expect(container.textContent).toContain('Metalness');
    // The per-material Reflective checkbox is retired; planar reflection is an actor.
    const labels = [...container.querySelectorAll('label')].map((el) => el.textContent);
    expect(labels.some((t) => t.trim() === 'Reflective')).toBe(false);
  });

  it('hints when no surface material override is assigned', async () => {
    const props = setup({ faceMaterials: {}, faceUVs: {}, materialId: null });
    const { container } = await mount(h(SelectedSurfaceDetailsSection, props));
    expect(container.textContent).toContain(
      'Assign a surface material above to edit Reflection for this face only.',
    );
  });
});

describe('Prefab section', () => {
  const instance = {
    name: 'Door',
    prefab: {
      prefabId: 'prefab_door', instanceId: 'inst_1', templateId: 'tpl_1', isRoot: true, overrides: { a: 1, b: 2 },
    },
  };

  function setup(selectedActor, overrides = {}) {
    return {
      selectedActor,
      disabled: false,
      prompt: vi.fn(async () => '  Gate  '),
      getPrefabDefinitionSync: vi.fn(() => ({ id: 'prefab_door' })),
      recordSelectedPrefabOverride: vi.fn(),
      revertSelectedPrefabOverride: vi.fn(),
      applyPrefabSourceUpdate: vi.fn(),
      updatePrefabAssetFromSelection: vi.fn(),
      unpackSelectedPrefab: vi.fn(),
      createPrefabFromSelection: vi.fn(),
      ...overrides,
    };
  }

  it('shows instance details and routes every instance button', async () => {
    const props = setup(instance);
    const { container } = await mount(h(PrefabDetailsSection, props));
    expect(container.textContent).toContain('Source: prefab_door · root');
    expect(container.textContent).toContain('Instance: inst_1');
    expect(container.textContent).toContain('Overrides: 2');
    expect(container.textContent).not.toContain('Source asset not loaded');

    await click(buttonByText(container, 'Record Override'));
    await click(buttonByText(container, 'Revert Override'));
    await click(buttonByText(container, 'Apply Source'));
    await click(buttonByText(container, 'Update Source'));
    await click(buttonByText(container, 'Unpack'));
    expect(props.recordSelectedPrefabOverride).toHaveBeenCalledTimes(1);
    expect(props.revertSelectedPrefabOverride).toHaveBeenCalledTimes(1);
    expect(props.applyPrefabSourceUpdate).toHaveBeenCalledWith('prefab_door');
    expect(props.updatePrefabAssetFromSelection).toHaveBeenCalledTimes(1);
    expect(props.unpackSelectedPrefab).toHaveBeenCalledTimes(1);
  });

  it('warns when the source prefab asset has not loaded', async () => {
    const props = setup(instance, { getPrefabDefinitionSync: vi.fn(() => null) });
    const { container } = await mount(h(PrefabDetailsSection, props));
    expect(container.textContent).toContain('Source asset not loaded');
  });

  it('a plain actor offers Create Prefab, which asks for a name and trims it', async () => {
    const props = setup({ name: 'Gate', prefab: null });
    const { container } = await mount(h(PrefabDetailsSection, props));
    expect(container.textContent).toContain('Not a prefab instance.');
    await click(buttonByText(container, 'Create Prefab From Selection'));
    expect(props.prompt).toHaveBeenCalledWith('Prefab name', { title: 'Create Prefab', initialValue: 'Gate' });
    expect(props.createPrefabFromSelection).toHaveBeenCalledWith('Gate');
  });

  it('cancelling or blanking the name creates nothing', async () => {
    for (const answer of [null, '   ']) {
      const props = setup({ name: 'Gate', prefab: null }, { prompt: vi.fn(async () => answer) });
      const { container } = await mount(h(PrefabDetailsSection, props));
      await click(buttonByText(container, 'Create Prefab From Selection'));
      expect(props.createPrefabFromSelection).not.toHaveBeenCalled();
    }
  });
});

describe('Pivot and Transform sections', () => {
  const actor = {
    contentOffset: { x: 1, y: 2, z: 3 },
    transform: {
      position: { x: 10, y: 20, z: 30 },
      rotation: { x: 0, y: 45, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
  };

  it('pivot preset buttons send their preset ids', async () => {
    const applyPivotPresetToSelected = vi.fn();
    const { container } = await mount(h(PivotDetailsSection, {
      selectedActor: actor,
      gridSize: 25,
      disabled: false,
      pivotEditMode: false,
      setPivotEditMode: vi.fn(),
      updateSelectedContentOffset: vi.fn(),
      applyPivotPresetToSelected,
    }));
    const expected = {
      Reset: 'original',
      Center: 'center',
      Bottom: 'bottomCenter',
      Top: 'topCenter',
      '−X': 'faceNx',
      '+X': 'facePx',
      '−Y': 'faceNy',
      '+Y': 'facePy',
      '−Z': 'faceNz',
      '+Z': 'facePz',
      'Corner −': 'cornerMin',
      'Corner +': 'cornerMax',
    };
    for (const [label, preset] of Object.entries(expected)) {
      applyPivotPresetToSelected.mockClear();
      await click(buttonByText(container, label));
      expect(applyPivotPresetToSelected, label).toHaveBeenCalledWith(preset);
    }
  });

  it('Pivot Edit toggles and the label reflects the current mode', async () => {
    const setPivotEditMode = vi.fn();
    const base = {
      selectedActor: actor,
      gridSize: 25,
      disabled: false,
      setPivotEditMode,
      updateSelectedContentOffset: vi.fn(),
      applyPivotPresetToSelected: vi.fn(),
    };
    const off = await mount(h(PivotDetailsSection, { ...base, pivotEditMode: false }));
    await click(buttonByText(off.container, 'Pivot Edit'));
    expect(setPivotEditMode).toHaveBeenLastCalledWith(true);
    const on = await mount(h(PivotDetailsSection, { ...base, pivotEditMode: true }));
    await click(buttonByText(on.container, 'Exit Pivot Edit'));
    expect(setPivotEditMode).toHaveBeenLastCalledWith(false);
  });

  it('content offset edits send one axis', async () => {
    const updateSelectedContentOffset = vi.fn();
    const { container } = await mount(h(PivotDetailsSection, {
      selectedActor: actor,
      gridSize: 25,
      disabled: false,
      pivotEditMode: false,
      setPivotEditMode: vi.fn(),
      updateSelectedContentOffset,
      applyPivotPresetToSelected: vi.fn(),
    }));
    const [, y] = axisInputs(container, 'Content offset');
    await setValue(y, '40');
    expect(updateSelectedContentOffset).toHaveBeenLastCalledWith({ y: 40 });
  });

  it('transform edits send location with snapping and rotation / scale without', async () => {
    const updateSelectedTransform = vi.fn();
    const { container } = await mount(h(TransformDetailsSection, {
      selectedActor: actor,
      gridSize: 25,
      disabled: false,
      updateSelectedTransform,
    }));
    const [x] = axisInputs(container, 'Location');
    expect(x.value).toBe('10');
    await setValue(x, '50');
    expect(updateSelectedTransform).toHaveBeenLastCalledWith({ position: { x: 50 } });
    const [, ry] = axisInputs(container, 'Rotation');
    expect(ry.value).toBe('45');
    await setValue(ry, '90');
    expect(updateSelectedTransform).toHaveBeenLastCalledWith({ rotation: { y: 90 } }, { snap: false });
    const [, , sz] = axisInputs(container, 'Scale');
    await setValue(sz, '2');
    expect(updateSelectedTransform).toHaveBeenLastCalledWith({ scale: { z: 2 } }, { snap: false });
  });
});

describe('Wall Join section', () => {
  function setup(brush, overrides = {}) {
    return {
      brush,
      disabled: false,
      joinSelectedWallToNearest: vi.fn(),
      updateSelectedBrush: vi.fn(),
      ...overrides,
    };
  }

  it('starts collapsed, and its three buttons send the right join request', async () => {
    const props = setup(new BrushComponent({}));
    const { container } = await mount(h(WallJoinDetailsSection, props));
    expect(container.querySelector('.bb-collapse__body')).toBeNull();
    await openSection(container, 'Wall Join');
    await click(buttonByText(container, 'Join Start'));
    expect(props.joinSelectedWallToNearest).toHaveBeenLastCalledWith({ movingEndId: 'start' });
    await click(buttonByText(container, 'Join End'));
    expect(props.joinSelectedWallToNearest).toHaveBeenLastCalledWith({ movingEndId: 'end' });
    await click(buttonByText(container, 'Join End + Orient'));
    expect(props.joinSelectedWallToNearest).toHaveBeenLastCalledWith({ movingEndId: 'end', orient: true });
  });

  it('miter fields update the brush, and an openings warning shows only when miters are set', async () => {
    const props = setup(new BrushComponent({ miterStart: 10, openings: [{ id: 'o', type: 'door', width: 100, height: 200 }] }));
    const { container } = await mount(h(WallJoinDetailsSection, props));
    await openSection(container, 'Wall Join');
    await setValue(fieldControl(container, 'Miter End (°)'), '15');
    expect(props.updateSelectedBrush).toHaveBeenLastCalledWith({ miterEnd: 15 });
    expect(container.textContent).toContain('Miters are ignored in mesh/collision');

    const plain = await mount(h(WallJoinDetailsSection, setup(new BrushComponent({ openings: [{ id: 'o', type: 'door', width: 100, height: 200 }] }))));
    await openSection(plain.container, 'Wall Join');
    expect(plain.container.textContent).not.toContain('Miters are ignored');
  });

  it('shows no miter fields when the selection has no Brush', async () => {
    const { container } = await mount(h(WallJoinDetailsSection, setup(null)));
    await openSection(container, 'Wall Join');
    expect(fieldControl(container, 'Miter Start (°)')).toBeNull();
  });
});

describe('Ramp, stair, column, curved wall and arch sections', () => {
  const cases = [
    {
      name: 'Ramp',
      Section: RampDetailsSection,
      prop: 'ramp',
      updater: 'updateSelectedRamp',
      make: () => new RampComponent({}),
      expectLabels: ['Width', 'Length (run)', 'Rise', 'Direction', 'Thickness', 'Material', 'Collidable'],
    },
    {
      name: 'Stairs',
      Section: StairDetailsSection,
      prop: 'stair',
      updater: 'updateSelectedStair',
      make: () => new StairComponent({}),
      expectLabels: ['Type'],
    },
    {
      name: 'Column',
      Section: ColumnDetailsSection,
      prop: 'column',
      updater: 'updateSelectedColumn',
      make: () => new ColumnComponent({}),
      expectLabels: ['Shape'],
    },
    {
      name: 'Curved Wall',
      Section: CurvedWallDetailsSection,
      prop: 'curvedWall',
      updater: 'updateSelectedCurvedWall',
      make: () => new CurvedWallComponent({}),
      expectLabels: ['Radius'],
    },
    {
      name: 'Arch',
      Section: ArchDetailsSection,
      prop: 'arch',
      updater: 'updateSelectedArch',
      make: () => new ArchComponent({}),
      expectLabels: ['Type'],
    },
  ];

  for (const c of cases) {
    it(`${c.name}: renders its fields and every edit goes to ${c.updater}`, async () => {
      const update = vi.fn();
      const { container } = await mount(h(c.Section, {
        [c.prop]: c.make(),
        disabled: false,
        gridSize: 25,
        materials: MATERIALS,
        [c.updater]: update,
      }));
      expect(container.querySelector('.bb-collapse__head').textContent.trim()).toBe(c.name);
      for (const label of c.expectLabels) {
        expect(fieldControl(container, label), label).not.toBeNull();
      }
      const numbers = [...container.querySelectorAll('input[type="number"]')];
      expect(numbers.length).toBeGreaterThan(0);
      for (const input of numbers) {
        update.mockClear();
        // Some fields clamp to their own min/max; type a value inside the allowed range.
        const lo = input.min === '' ? -Infinity : Number(input.min);
        const hi = input.max === '' ? Infinity : Number(input.max);
        let typed = Math.min(hi, Math.max(lo, 77));
        if (typed === Number(input.value)) typed = Math.min(hi, Math.max(lo, 78)) === typed ? typed - 1 : typed + 1;
        await setValue(input, String(typed));
        expect(update, 'number field').toHaveBeenCalledTimes(1);
        expect(Object.values(update.mock.calls[0][0])).toContain(typed);
      }
      const selects = [...container.querySelectorAll('select')];
      for (const select of selects) {
        update.mockClear();
        const target = [...select.options].find((o) => o.value !== select.value);
        await setValue(select, target.value);
        expect(update, 'select field').toHaveBeenCalledTimes(1);
      }
    });

    it(`${c.name}: disables every control during Play mode`, async () => {
      const { container } = await mount(h(c.Section, {
        [c.prop]: c.make(),
        disabled: true,
        gridSize: 25,
        materials: MATERIALS,
        [c.updater]: vi.fn(),
      }));
      const controls = [...container.querySelectorAll('input, select')];
      expect(controls.length).toBeGreaterThan(0);
      expect(controls.every((el) => el.disabled)).toBe(true);
    });
  }

  it('Ramp: collidable and direction edits send exactly their field', async () => {
    const updateSelectedRamp = vi.fn();
    const { container } = await mount(h(RampDetailsSection, {
      ramp: new RampComponent({}),
      disabled: false,
      gridSize: 25,
      materials: MATERIALS,
      updateSelectedRamp,
    }));
    await setValue(fieldControl(container, 'Direction'), 'x-');
    expect(updateSelectedRamp).toHaveBeenLastCalledWith({ direction: 'x-' });
    await click(fieldControl(container, 'Collidable'));
    expect(updateSelectedRamp).toHaveBeenLastCalledWith({ collidable: false });
    await setValue(fieldControl(container, 'Material'), '');
    expect(updateSelectedRamp).toHaveBeenLastCalledWith({ materialId: null, faceMaterials: null });
  });
});
