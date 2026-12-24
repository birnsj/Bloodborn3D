// @vitest-environment jsdom
/**
 * The real Details panel inside the real editor state: select an actor, use the panel,
 * and check the level data changed (and that Undo reverts it). Complements
 * detailsPanelSections.test.js, which tests each section with stub callbacks; this
 * file catches mistakes in how DetailsPanel hands editor actions to those sections.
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
  sectionTitles,
  setValue,
} from './helpers/reactTestUtils.js';

const io = vi.hoisted(() => ({ levels: {} }));

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async (name) => {
    if (!(name in io.levels)) throw new Error(`Level not found: ${name}`);
    return structuredClone(io.levels[name]);
  }),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => Object.keys(io.levels)),
}));

const assetBrowser = vi.hoisted(() => ({
  value: {
    assetResolver: {},
    revision: 0,
    registry: { schemaVersion: 1, assets: [] },
    selectedAsset: null,
    selectedAssetIds: [],
    selectAsset: () => {},
    getMaterialDefinition: async () => null,
    saveMaterialDefinition: async () => null,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  },
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => assetBrowser.value,
}));

// The material editor needs the dock layout provider, which is not part of this test.
vi.mock('../editor/details/MaterialDefinitionEditor.jsx', () => ({
  MaterialDefinitionEditor: () => null,
}));

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
    }
    syncFromWorld() {}
    syncIncremental() {}
    setEditMode() {}
    setSelection() {}
    setGridSize() {}
    setAssetResolver() {}
    setSize() {}
    setTransformMode() {}
    setPivotEditMode() {}
    setSurfaceSelection() {}
    setGeometrySelection() {}
    applyWorldScene() {}
    applyPostProcessing() {}
    getStaticMeshSlots() { return []; }
    render() {}
    dispose() {}
  }
  return { SceneView: FakeSceneView };
});

vi.mock('../runtime/PlayerController.js', async () => {
  const THREE = await import('three');
  class FakePlayerController {
    constructor() { this.camera = new THREE.PerspectiveCamera(); }
    start() {}
    stop() {}
    update() {}
    syncCamera() {}
    setLookOptions() {}
  }
  return { PlayerController: FakePlayerController };
});

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { DetailsPanel } = await import('../editor/layout/DetailsPanel.jsx');
const { Actor } = await import('../core/Actor.js');
const { Transform } = await import('../core/Transform.js');
const { World } = await import('../core/World.js');
const { BrushComponent } = await import('../components/BrushComponent.js');
const { RampComponent } = await import('../components/RampComponent.js');
const { StairComponent } = await import('../components/StairComponent.js');
const { ColumnComponent } = await import('../components/ColumnComponent.js');
const { CurvedWallComponent } = await import('../components/CurvedWallComponent.js');
const { ArchComponent } = await import('../components/ArchComponent.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');

function makeActor(id, component, { tags = [], position = { x: 0, y: 0, z: 0 } } = {}) {
  return new Actor({
    id,
    name: `Name ${id}`,
    tags,
    transform: new Transform({ position }),
    components: [component],
  });
}

function makeLevel() {
  const world = new World({ name: 'Details Wiring', schemaVersion: 2 });
  world.addActor(makeActor('block', new BrushComponent({ size: { x: 300, y: 300, z: 300 } })));
  world.addActor(makeActor('wall', new BrushComponent({ size: { x: 400, y: 300, z: 20 } }), { tags: ['wall'] }));
  world.addActor(makeActor('ramp', new RampComponent({})));
  world.addActor(makeActor('stair', new StairComponent({})));
  world.addActor(makeActor('column', new ColumnComponent({})));
  world.addActor(makeActor('arch', new ArchComponent({})));
  world.addActor(makeActor('curved', new CurvedWallComponent({})));
  return serializeLevel(world);
}

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}
const capture = (value) => { latest.editor = value; };
const editor = () => latest.editor;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  io.levels = { 'test-room.json': makeLevel() };
});

afterEach(async () => {
  await cleanupMounted();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mountPanel() {
  const view = await mount(
    h(EditorDialogProvider, null,
      h(EditorProvider, null, h(Probe, { capture }), h(DetailsPanel))),
  );
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  return view;
}

async function select(...ids) {
  await act(async () => { editor().selectActors(ids); });
}

const actor = (id) => editor().world.getActor(id);

describe('Details panel inside the editor', () => {
  it('asks for a selection when nothing is selected', async () => {
    const { container } = await mountPanel();
    expect(container.textContent).toContain('Select an actor in the viewport or outliner');
    expect(sectionTitles(container)).toEqual([]);
  });

  it('a plain brush shows the brush sections but not the wall-only ones', async () => {
    const { container } = await mountPanel();
    await select('block');
    expect(container.querySelector('.bb-details-id').textContent).toBe('block');
    const titles = sectionTitles(container);
    expect(titles).toEqual(expect.arrayContaining([
      'Actor', 'Hierarchy', 'Prefab', 'Transform', 'Pivot', 'Brush', 'Extrude / Clip', 'Material', 'Collision',
    ]));
    expect(titles).not.toContain('Wall Join');
    expect(titles).not.toContain('Openings');
    expect(titles).not.toContain('Ramp');
  });

  it('a wall brush adds Wall Join and Openings; making it subtractive removes them', async () => {
    const { container } = await mountPanel();
    await select('wall');
    expect(sectionTitles(container)).toEqual(expect.arrayContaining(['Wall Join', 'Openings']));
    await setValue(fieldControl(container, 'Operation'), 'subtract');
    expect(actor('wall').getComponent('Brush').operation).toBe('subtract');
    expect(sectionTitles(container)).not.toContain('Wall Join');
    expect(sectionTitles(container)).not.toContain('Openings');
  });

  it('AI Authoring on Details offers a Material dropdown', async () => {
    const { container } = await mountPanel();
    await select('block');
    await openSection(container, 'AI Authoring');
    const material = [...container.querySelectorAll('label.bb-field')]
      .find((label) => label.querySelector('span')?.textContent.trim() === 'Material');
    expect(material).toBeTruthy();
    expect(material.querySelector('select, button')).toBeTruthy();
    expect(container.textContent).toContain('Choose a material, then say use this or change texture.');
    expect(container.querySelector('textarea.bb-ai-authoring__prompt')?.getAttribute('placeholder'))
      .toBe('use this, change texture, or describe what to create or change…');
  });

  it('Collapse All hides the Actor section with the other sections', async () => {
    const { container } = await mountPanel();
    await select('block');
    expect(container.querySelector('.bb-details-identity input')).toBeTruthy();
    await click(buttonByText(container, 'Collapse All'));
    expect(container.querySelector('.bb-details-identity input')).toBeNull();
    expect(sectionTitles(container)).toContain('Actor');
    await click(buttonByText(container, 'Expand All'));
    expect(container.querySelector('.bb-details-identity input')?.value).toBe('Name block');
  });

  it('renaming from the panel renames the actor, and Undo restores it', async () => {
    const { container } = await mountPanel();
    await select('block');
    const nameInput = container.querySelector('.bb-details-identity input');
    expect(nameInput.value).toBe('Name block');
    await setValue(nameInput, 'Renamed');
    expect(actor('block').name).toBe('Renamed');
    await act(async () => { editor().undo(); });
    expect(actor('block').name).toBe('Name block');
  });

  it('Transform location edits move the actor, and Undo puts it back', async () => {
    const { container } = await mountPanel();
    await select('block');
    const [x] = axisInputs(container, 'Location');
    await setValue(x, '150');
    expect(actor('block').transform.position.x).toBe(150);
    await act(async () => { editor().undo(); });
    expect(actor('block').transform.position.x).toBe(0);
  });

  it('Brush dimension edits resize the real brush', async () => {
    const { container } = await mountPanel();
    await select('block');
    const [, y] = axisInputs(container, 'Dimensions');
    await setValue(y, '350');
    expect(actor('block').getComponent('Brush').size.y).toBe(350);
    expect(actor('block').getComponent('Brush').size.x).toBe(300);
  });

  it('the Locked checkbox locks the actor', async () => {
    const { container } = await mountPanel();
    await select('block');
    await click(fieldControl(container, 'Locked'));
    expect(actor('block').locked).toBe(true);
  });

  it('choosing a Parent reparents the actor', async () => {
    const { container } = await mountPanel();
    await select('ramp');
    await setValue(fieldControl(container, 'Parent'), 'block');
    expect(actor('ramp').parentId).toBe('block');
  });

  it('Add Door adds an opening to the wall, Remove deletes it, and Undo brings it back', async () => {
    const { container } = await mountPanel();
    await select('wall');
    expect(actor('wall').getComponent('Brush').openings ?? []).toHaveLength(0);
    await click(buttonByText(container, 'Add Door'));
    const openings = actor('wall').getComponent('Brush').openings;
    expect(openings).toHaveLength(1);
    expect(container.querySelectorAll('.bb-opening-card')).toHaveLength(1);

    await click(buttonByText(container, 'Remove'));
    expect(actor('wall').getComponent('Brush').openings ?? []).toHaveLength(0);
    expect(container.querySelectorAll('.bb-opening-card')).toHaveLength(0);

    await act(async () => { editor().undo(); });
    expect(actor('wall').getComponent('Brush').openings).toHaveLength(1);
  });

  it('Wall Join miter fields write to the wall brush', async () => {
    const { container } = await mountPanel();
    await select('wall');
    await openSection(container, 'Wall Join');
    await setValue(fieldControl(container, 'Miter Start (°)'), '30');
    expect(actor('wall').getComponent('Brush').miterStart).toBe(30);
  });

  it('shows how many actors are selected and edits the primary (last) one', async () => {
    const { container } = await mountPanel();
    await select('block', 'ramp');
    expect(container.textContent).toContain('2 selected · editing primary');
    expect(container.querySelector('.bb-details-id').textContent).toBe('ramp');
  });

  it('Duplicate and Delete in the identity block change the level', async () => {
    const { container } = await mountPanel();
    await select('block');
    const before = editor().world.actors.length;
    await click(buttonByText(container, 'Duplicate'));
    expect(editor().world.actors.length).toBe(before + 1);
    await click(buttonByText(container, 'Delete'));
    expect(editor().world.actors.length).toBe(before);
  });

  const parametric = [
    { id: 'ramp', title: 'Ramp', type: 'Ramp', field: 'Direction', value: 'x-', key: 'direction' },
    { id: 'stair', title: 'Stairs', type: 'Stair', field: 'Type', value: 'spiral', key: 'stairType' },
    { id: 'column', title: 'Column', type: 'Column', field: 'Shape', value: 'square', key: 'shape' },
    { id: 'arch', title: 'Arch', type: 'Arch', field: 'Type', value: 'gothic', key: 'archType' },
  ];
  for (const p of parametric) {
    it(`${p.title}: its section appears and a select edit changes the real component`, async () => {
      const { container } = await mountPanel();
      await select(p.id);
      expect(sectionTitles(container)).toContain(p.title);
      const select_ = fieldControl(container, p.field);
      const options = [...select_.options].map((o) => o.value);
      const target = options.includes(p.value) ? p.value : options.find((v) => v !== select_.value);
      await setValue(select_, target);
      expect(actor(p.id).getComponent(p.type)[p.key]).toBe(target);
    });
  }

  it('Curved Wall: its section appears with Wall Join, and Radius edits the real component', async () => {
    const { container } = await mountPanel();
    await select('curved');
    expect(sectionTitles(container)).toEqual(expect.arrayContaining(['Curved Wall', 'Wall Join']));
    await setValue(fieldControl(container, 'Radius'), '450');
    expect(actor('curved').getComponent('CurvedWall').radius).toBe(450);
  });
});
