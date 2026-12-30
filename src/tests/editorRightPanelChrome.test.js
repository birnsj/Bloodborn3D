// @vitest-environment jsdom
/**
 * Works windows put the editor title at the top of the right-hand details panel,
 * and those panels expose Collapse All for their sections.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';
import { buttonByText, cleanupMounted, click, mount } from './helpers/reactTestUtils.js';
import { skyWorksMocks } from './helpers/skyWorksMocks.js';

vi.mock('../editor/materials/MaterialPreviewParts.jsx', () => ({
  MaterialPreviewStage: () => null,
}));
vi.mock('../editor/particles/ParticlePreviewParts.jsx', () => ({
  ParticlePreviewStage: () => null,
}));

const { EditorContextMenuProvider } = await import('../ui/contextMenu/EditorContextMenu.jsx');
const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { MaterialEditor } = await import('../editor/materials/MaterialEditor.jsx');
const { ParticleEditor } = await import('../editor/particles/ParticleEditor.jsx');
const { CharactersInspectorPanel } = await import('../editor/characters/CharactersInspectorPanel.jsx');
const { AnimationInspectorPanel } = await import('../editor/animation/AnimationInspectorPanel.jsx');
const { InspectorPanel } = await import('../editor/videoEditor/InspectorPanel.jsx');
const { resetVideoEditorUi } = await import('../editor/videoEditor/videoEditorStore.js');

function identityTitle(root) {
  return root.querySelector('.bb-editor-identity__title')?.textContent || '';
}

describe('Works titles sit above the right panel', () => {
  afterEach(async () => {
    await cleanupMounted();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    const sky = createSkyboxDefinition({
      id: 'sky_chrome',
      name: 'Chrome Sky',
      imageAssetId: null,
      updatedAt: 1,
    });
    skyWorksMocks.registry = {
      schemaVersion: 1,
      folders: [],
      assets: [
        normalizeAssetEntry({
          id: sky.id,
          kind: 'skybox',
          name: sky.name,
          path: `skyboxes/${sky.id}.json`,
          updatedAt: sky.updatedAt,
          meta: skyboxRegistryMeta(sky),
        }),
      ],
    };
    setSkyboxEditorAssetId('sky_chrome');
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    resetVideoEditorUi();
  });

  it('puts Sky Works at the top of the sky details panel and Collapse All hides Library', async () => {
    const { container } = await mount(h(SkyboxWorkspace));
    const sidebar = container.querySelector('.bb-skybox-editor__sidebar');
    expect(sidebar.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('skyboxEditor');
    expect(identityTitle(sidebar)).toBe('Sky Works');
    expect(container.querySelector('.bb-skybox-editor-root > .bb-editor-identity')).toBeNull();
    expect(sidebar.querySelector('[aria-label="Search inspector"]')).toBeTruthy();
    const toolbar = sidebar.querySelector('.bb-skybox-editor__sidebar-toolbar');
    const collapse = buttonByText(toolbar, 'Collapse All');
    expect(toolbar.lastElementChild.contains(collapse)).toBe(true);
    expect([...toolbar.querySelectorAll('button')].some((b) => b.getAttribute('aria-label') === 'Save sky scene')).toBe(false);
    const library = [...sidebar.querySelectorAll('.bb-collapse__head')]
      .find((head) => head.textContent.trim() === 'Library');
    expect(library.parentElement.querySelector('.bb-collapse__body')).toBeTruthy();
    await click(buttonByText(sidebar, 'Collapse All'));
    expect(library.parentElement.querySelector('.bb-collapse__body')).toBeNull();
    expect(buttonByText(sidebar, 'Expand All')).toBeTruthy();
  });

  it('puts Materials and Visual FX titles at the top of their right panels', async () => {
    const material = await mount(h(MaterialEditor, {
      draft: null,
      setDraft: () => {},
      title: 'Material',
      dirty: false,
      loading: false,
      saving: false,
      picker: null,
      toolbar: null,
      preview: { shape: 'sphere', onShapeChange: () => {}, showFloor: false },
      form: {},
    }));
    const materialSidebar = material.container.querySelector('.bb-material-editor__sidebar');
    expect(materialSidebar.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('materialEditor');
    expect(identityTitle(materialSidebar)).toBe('Materials');

    const particles = await mount(h(ParticleEditor, {
      draft: null,
      setDraft: () => {},
      title: 'Particle System',
      dirty: false,
      loading: false,
      saving: false,
      picker: null,
      toolbar: null,
      preview: {},
      form: {},
    }));
    const particleSidebar = particles.container.querySelector('.bb-particle-editor__sidebar');
    expect(particleSidebar.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('particleEditor');
    expect(identityTitle(particleSidebar)).toBe('Visual FX');
  });

  it('puts Avatars and Motion Shop titles at the top of the inspector', async () => {
    const avatars = await mount(h(EditorContextMenuProvider, null, h(CharactersInspectorPanel, { character: null, controller: null })));
    const avatarPanel = avatars.container.querySelector('.bb-characters__inspector');
    expect(avatarPanel.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('charactersEditor');
    expect(identityTitle(avatarPanel)).toBe('Avatars');

    const motion = await mount(h(EditorContextMenuProvider, null, h(AnimationInspectorPanel, {})));
    const motionPanel = motion.container.querySelector('.bb-animation__inspector');
    expect(motionPanel.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('animationEditor');
    expect(identityTitle(motionPanel)).toBe('Motion Shop');
    expect(buttonByText(motionPanel, 'Collapse All')).toBeTruthy();
  });

  it('puts Movie Works above the inspector and Collapse All hides Sequence', async () => {
    const { container } = await mount(h(InspectorPanel, { registry: { assets: [] } }));
    const inspector = container.querySelector('.bb-ve-inspector');
    expect(inspector.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('videoEditor');
    expect(identityTitle(inspector)).toBe('Movie Works');
    const sequence = [...inspector.querySelectorAll('.bb-collapse__head')]
      .find((head) => head.textContent.trim() === 'Sequence');
    expect(sequence.parentElement.querySelector('.bb-collapse__body')).toBeTruthy();
    await click(buttonByText(inspector, 'Collapse All'));
    expect(sequence.parentElement.querySelector('.bb-collapse__body')).toBeNull();
  });
});
