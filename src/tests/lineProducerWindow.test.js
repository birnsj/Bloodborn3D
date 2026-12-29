/** @vitest-environment jsdom */
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LineProducerWindow from '../editor/lineProducer/LineProducerWindow.jsx';
import { survivingFolder } from '../editor/lineProducer/lineProducerApplyActions.js';
import { createProposalStore } from '../editor/lineProducer/proposalStore.js';
import { setLineProducerOpen } from '../editor/lineProducer/windowStore.js';
import {
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';
import { setTextureEditorAssetId } from '../editor/assets/textureEditorSession.js';
import { buttonByText as textButton, cleanupMounted, click, mount, setValue } from './helpers/reactTestUtils.js';

const buttonByText = (container, text) => textButton(container, text)
  || [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === text)
  || null;

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: { assets: [], folders: ['Project Content/Textures', 'Project Content/Meshes'] },
    folders: ['Project Content/Textures', 'Project Content/Meshes'],
    materialDefs: {},
    prefabDefs: {},
    revision: 0,
    refreshRegistry: () => refreshRegistry(),
    forgetAssetDefinitions: (id) => forgetAssetDefinitions(id),
  }),
}));

const findReferences = vi.fn(async () => {});
const refreshRegistry = vi.fn(async () => {});
const forgetAssetDefinitions = vi.fn();
vi.mock('../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ findReferences }),
}));

function jsonResponse(body) {
  return {
    ok: true,
    json: async () => body,
  };
}

const REGISTRY_ASSETS = [
  {
    id: 'tex_crate',
    kind: 'texture',
    name: 'Crate',
    folder: 'Project Content/Textures',
    path: 'Project Content/Textures/tex_crate.png',
    originalName: 'crate.png',
    tags: ['wood'],
    meta: {},
  },
  {
    id: 'mesh_box',
    kind: 'mesh',
    name: 'Box',
    folder: 'Project Content/Meshes',
    path: 'Project Content/Meshes/mesh_box.glb',
    originalName: 'box.glb',
    tags: [],
    meta: { meshyTaskId: 'task-1', originalGenerationPrompt: 'wooden box' },
  },
  {
    id: 'tex_engine',
    kind: 'texture',
    name: 'Engine Wall',
    folder: 'Engine Content/Textures',
    path: 'Engine Content/Textures/tex_engine.png',
    originalName: 'wall.png',
    tags: [],
    meta: {},
  },
  {
    id: 'lvl_room',
    kind: 'level',
    name: 'Room',
    folder: 'Project Content/Levels',
    path: 'Project Content/Levels/room.json',
    originalName: 'room.json',
    tags: [],
    meta: {},
  },
];

const REGISTRY = {
  assets: REGISTRY_ASSETS,
};

afterEach(async () => {
  await cleanupMounted();
  window.localStorage.clear();
  setLineProducerOpen(false);
  vi.unstubAllGlobals();
  findReferences.mockClear();
  resetAssetCloseGuardsForTests();
  setTextureEditorAssetId(null, { force: true });
});

describe('Line Producer window', () => {
  it('scans the active project, edits a proposal, and resets without changing the registry', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      const href = String(url);
      if (href.includes('/api/projects')) {
        return jsonResponse({ ok: true, project: { id: 'alpha', name: 'Alpha Project' } });
      }
      if (href.includes('/api/assets')) return jsonResponse(registry);
      if (href.includes('/api/line-producer-rules')) {
        return jsonResponse({ ok: true, projectId: 'alpha', rules: null });
      }
      if (href.includes('/api/line-producer-apply')) {
        return jsonResponse({ ok: true, projectId: 'alpha', canUndo: false, lastApply: null });
      }
      throw new Error(`unexpected fetch ${href}`);
    }));

    const host = document.createElement('div');
    host.className = 'bb-app';
    document.body.appendChild(host);
    const view = await mount(createElement(LineProducerWindow));
    host.appendChild(view.container);

    await vi.waitFor(() => {
      expect(view.container.textContent).toContain('Alpha Project');
      expect(view.container.textContent).toContain('3 eligible');
    });

    expect(view.container.textContent).toContain('Crate');
    expect(view.container.textContent).toContain('Box');
    expect(view.container.textContent).toContain('Engine Wall');
    expect(view.container.textContent).not.toContain('Room');

    const sidebar = view.container.querySelector('.bb-lineprod__sidebar');
    expect(sidebar.firstElementChild.getAttribute('data-bb-editor-identity')).toBe('lineProducer');
    const actions = [...sidebar.querySelectorAll('.bb-editor-actions button')];
    expect(actions.map((b) => b.getAttribute('aria-label')))
      .toEqual(['Apply Changes', 'Undo Last Apply', 'Reset Proposals', 'Scan Project']);
    for (const action of actions) expect(action.querySelector('svg')).toBeTruthy();
    for (const control of view.container.querySelectorAll('.bb-lineprod__body input:not([type="checkbox"]):not([type="range"]), .bb-lineprod__body select')) {
      expect(control.matches('.bb-input, .bb-select'), control.getAttribute('aria-label')).toBe(true);
    }
    const proposals = [...sidebar.querySelectorAll('.bb-collapse__head')].find((h) => h.textContent.trim() === 'Proposals');
    await click(buttonByText(sidebar, 'Collapse All'));
    expect(proposals.parentElement.querySelector('.bb-collapse__body')).toBeNull();
    await click(buttonByText(sidebar, 'Expand All'));
    expect(proposals.parentElement.querySelector('.bb-collapse__body')).toBeTruthy();
    expect(view.container.textContent).toContain('Only checked assets can be renamed or moved');
    expect(view.container.querySelector('input[aria-label="Lock Crate to its content root"]')?.checked).toBe(false);
    expect(view.container.querySelector('input[aria-label="Lock Engine Wall to its content root"]')?.checked).toBe(true);
    const sizeSlider = view.container.querySelector('input[aria-label="Row and preview size"]');
    expect(sizeSlider?.value).toBe('28');
    expect(view.container.querySelector('tbody .bb-asset-thumb')?.style.width).toBe('28px');
    await setValue(sizeSlider, '64');
    expect(view.container.querySelector('input[aria-label="Row and preview size"]')?.value).toBe('64');
    expect(view.container.querySelector('tbody .bb-asset-thumb')?.style.width).toBe('64px');
    expect(window.localStorage.getItem('bb.lineProducer.rowSize.v1')).toBe('64');
    await setValue(view.container.querySelector('input[aria-label="Search assets"]'), 'Crate');
    await click(buttonByText(view.container, 'Unlock Engine Content'));
    await setValue(view.container.querySelector('input[aria-label="Search assets"]'), '');
    expect(view.container.querySelector('input[aria-label="Lock Engine Wall to its content root"]')?.checked).toBe(false);
    await click(buttonByText(view.container, 'Lock Engine Content'));
    expect(view.container.querySelector('input[aria-label="Lock Engine Wall to its content root"]')?.checked).toBe(true);
    await click(buttonByText(view.container, 'Lock Project Content'));
    expect(view.container.querySelector('input[aria-label="Lock Crate to its content root"]')?.checked).toBe(true);
    await click(buttonByText(view.container, 'Unlock Project Content'));
    expect(view.container.querySelector('input[aria-label="Lock Crate to its content root"]')?.checked).toBe(false);
    expect(buttonByText(view.container, 'Rules')?.disabled).toBe(false);
    expect(buttonByText(view.container, 'Apply Changes')?.disabled).toBe(true);
    expect(view.container.textContent).toContain('Conflicts');

    await click(buttonByText(view.container, 'Rules'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('[aria-label="Line Producer rules"]')).toBeTruthy();
    });
    expect(view.container.querySelector('input[aria-label="Texture prefix"]')?.value).toBe('T_');
    await click(buttonByText(view.container, 'Cancel'));

    await click(buttonByText(view.container, 'Generate Proposals'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('input[aria-label="Proposed name for Crate"]')?.value).toBe('T_Crate');
    });
    await click(view.container.querySelector('input[aria-label="Select Crate"]'));
    expect(buttonByText(view.container, 'Apply Changes')?.disabled).toBe(false);
    await click(buttonByText(view.container, 'Apply Changes'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('[aria-label="Confirm Line Producer apply"]')).toBeTruthy();
    });
    expect(view.container.textContent).toContain('Crate → T_Crate');
    expect(view.container.textContent).toMatch(/display rename/);
    await click(view.container.querySelector('[aria-label="Cancel apply"]'));
    expect(view.container.querySelector('[aria-label="Confirm Line Producer apply"]')).toBeNull();
    await click(buttonByText(view.container, 'Reset Proposals'));

    const proposed = view.container.querySelector('input[aria-label="Proposed name for Crate"]');
    await setValue(proposed, 'Wooden Crate');
    expect(view.container.textContent).toContain('1 proposed');
    expect(view.container.textContent).toContain('Proposed change');

    const row = [...view.container.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('Box'));
    await click(row);
    const details = buttonByText(view.container, 'Details');
    if (!details.parentElement.querySelector('.bb-collapse__body')) await click(details);
    await vi.waitFor(() => {
      expect(view.container.querySelector('input[value="mesh_box"]')).toBeTruthy();
    });
    expect([...view.container.querySelectorAll('input')].some((input) => input.value === 'Meshy')).toBe(true);
    expect(view.container.textContent).toContain('wooden box');

    await click(buttonByText(view.container, 'Find References…'));
    expect(findReferences).toHaveBeenCalledWith('mesh_box');

    await click(buttonByText(view.container, 'Reset Proposals'));
    expect(view.container.querySelector('input[aria-label="Proposed name for Crate"]')?.value).toBe('Crate');
    expect(view.container.textContent).toContain('0 proposed');
    expect(registry).toEqual(REGISTRY);

    await click(view.container.querySelector('[title="Close Line Producer"], [aria-label="Close Line Producer"]')
      || buttonByText(view.container, '×'));
    host.remove();
  });

  async function openApplyForCrate(fetchImpl) {
    vi.stubGlobal('fetch', fetchImpl);
    const host = document.createElement('div');
    host.className = 'bb-app';
    document.body.appendChild(host);
    const view = await mount(createElement(LineProducerWindow));
    host.appendChild(view.container);
    await vi.waitFor(() => {
      expect(view.container.textContent).toContain('Alpha Project');
    });
    await click(buttonByText(view.container, 'Generate Proposals'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('input[aria-label="Proposed name for Crate"]')?.value).toBe('T_Crate');
    });
    await click(view.container.querySelector('input[aria-label="Select Crate"]'));
    await click(buttonByText(view.container, 'Apply Changes'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('[aria-label="Confirm Line Producer apply"]')).toBeTruthy();
    });
    return { host, view };
  }

  it('asks before applying selected assets the filters hide', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    const { host, view } = await openApplyForCrate(stubApplyFetch(registry, async () => jsonResponse({ ok: true })));
    await click(view.container.querySelector('[aria-label="Cancel apply"]'));
    await click(view.container.querySelector('input[aria-label="Select Box"]'));
    const search = view.container.querySelector('input[aria-label="Search assets"]');
    await setValue(search, 'Crate');
    await vi.waitFor(() => {
      expect(view.container.textContent).toContain('2 selected (1 hidden by filters)');
    });
    await click(buttonByText(view.container, 'Apply Changes'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('[aria-label="Hidden selected assets"]')).toBeTruthy();
    });
    await click(buttonByText(view.container, 'Cancel'));
    expect(view.container.querySelector('[aria-label="Confirm Line Producer apply"]')).toBeNull();
    await click(buttonByText(view.container, 'Apply Changes'));
    await click(buttonByText(view.container, 'Apply visible selected assets only'));
    await vi.waitFor(() => {
      const dialog = view.container.querySelector('[aria-label="Confirm Line Producer apply"]');
      expect(dialog?.textContent).toContain('Crate → T_Crate');
      expect(dialog?.textContent).not.toContain('Box →');
    });
    host.remove();
  });

  function stubApplyFetch(registry, onApply) {
    return vi.fn(async (url, options = {}) => {
      const href = String(url);
      if (href.includes('/api/projects')) {
        return jsonResponse({ ok: true, project: { id: 'alpha', name: 'Alpha Project' } });
      }
      if (href.includes('/api/assets')) return jsonResponse(registry);
      if (href.includes('/api/line-producer-rules')) {
        return jsonResponse({ ok: true, projectId: 'alpha', rules: null });
      }
      if (href.includes('/api/line-producer-apply')) {
        if ((options.method || 'GET') === 'POST') {
          const body = JSON.parse(options.body || '{}');
          if (body.action === 'preflight') {
            return jsonResponse({ ok: true, diskBlocked: [], plan: { canApply: true } });
          }
          return onApply(options);
        }
        return jsonResponse({ ok: true, projectId: 'alpha', canUndo: false, lastApply: null });
      }
      throw new Error(`unexpected fetch ${href}`);
    });
  }

  it('asks a dirty matching editor before apply and honors Save, Discard, and Cancel', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    const applyPost = vi.fn(async () => jsonResponse({
      ok: true,
      applied: [{ id: 'tex_crate', beforeName: 'Crate', afterName: 'T_Crate' }],
    }));
    setTextureEditorAssetId('tex_crate', { force: true });
    const save = vi.fn(async () => {});
    const discard = vi.fn();
    registerAssetCloseGuard('textureEditor', {
      label: 'Texture',
      isDirty: () => true,
      save,
      discard,
    });

    installAssetClosePrompt(async () => 'cancel');
    let mounted = await openApplyForCrate(stubApplyFetch(registry, applyPost));
    await click(buttonByText(mounted.view.container, 'Confirm Apply'));
    await vi.waitFor(() => {
      const dialog = mounted.view.container.querySelector('[aria-label="Confirm Line Producer apply"]');
      expect(dialog.textContent).toMatch(/cancelled/i);
    });
    expect(applyPost).not.toHaveBeenCalled();
    await cleanupMounted();
    mounted.host.remove();

    installAssetClosePrompt(async () => 'save');
    mounted = await openApplyForCrate(stubApplyFetch(registry, applyPost));
    await click(buttonByText(mounted.view.container, 'Confirm Apply'));
    await vi.waitFor(() => {
      expect(applyPost).toHaveBeenCalledTimes(1);
    });
    expect(save).toHaveBeenCalled();
    await cleanupMounted();
    mounted.host.remove();

    installAssetClosePrompt(async () => 'discard');
    applyPost.mockClear();
    mounted = await openApplyForCrate(stubApplyFetch(registry, applyPost));
    await click(buttonByText(mounted.view.container, 'Confirm Apply'));
    await vi.waitFor(() => {
      expect(applyPost).toHaveBeenCalledTimes(1);
    });
    expect(discard).toHaveBeenCalled();
    mounted.host.remove();
  });

  it('does not report a finished apply as failed when the editor refresh throws', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    const applyPost = vi.fn(async () => jsonResponse({
      ok: true,
      applied: [{ id: 'tex_crate', beforeName: 'Crate', afterName: 'T_Crate' }],
    }));
    const { host, view } = await openApplyForCrate(stubApplyFetch(registry, applyPost));
    refreshRegistry.mockRejectedValueOnce(new Error('offline'));
    await click(buttonByText(view.container, 'Confirm Apply'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('[role="status"]')?.textContent)
        .toMatch(/^Applied 1 display rename.*could not refresh \(offline\)/);
    });
    expect(view.container.querySelector('[aria-label="Confirm Line Producer apply"]')).toBeNull();
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
    // Otherwise a cached particle or prefab definition would save the old name back.
    expect(forgetAssetDefinitions).toHaveBeenCalledWith('tex_crate');
    host.remove();
  });

  it('suggests a Needs Review name from metadata and does not change the registry', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    registry.assets.push({
      id: 'tex_abc123456789',
      kind: 'texture',
      name: 'tex_abc123456789',
      folder: 'Project Content/Textures',
      path: 'Project Content/Textures/tex_abc123456789.png',
      originalName: '',
      tags: [],
      meta: { description: 'A weathered oak crate with iron bands in a warehouse aisle.' },
    });
    const before = JSON.parse(JSON.stringify(registry));
    const llmCalls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      const href = String(url);
      const payload = (body) => ({
        ok: true,
        json: async () => body,
        text: async () => JSON.stringify(body),
      });
      if (href.includes('/api/projects')) {
        return payload({ ok: true, project: { id: 'alpha', name: 'Alpha Project' } });
      }
      if (href.includes('/api/assets')) return payload(registry);
      if (href.includes('/api/line-producer-rules')) {
        return payload({ ok: true, projectId: 'alpha', rules: null });
      }
      if (href.includes('/api/line-producer-apply')) {
        return payload({ ok: true, projectId: 'alpha', canUndo: false, lastApply: null });
      }
      if (href.includes('/api/llm')) {
        llmCalls.push({ href, body: options.body ? JSON.parse(options.body) : null });
        if (href.includes('action=status')) {
          return payload({ ok: true, prefs: { provider: 'ollama', model: 'local-test' } });
        }
        if (href.includes('action=estimate')) {
          return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local' });
        }
        if (href.includes('action=chat')) {
          return payload({
            ok: true,
            reply: JSON.stringify({
              suggestions: [{
                id: 'a1',
                name: 'Oak Crate',
                folder: 'Project Content/Textures',
                reason: 'The subject is an oak crate.',
              }],
            }),
          });
        }
      }
      throw new Error(`unexpected fetch ${href}`);
    }));

    const host = document.createElement('div');
    host.className = 'bb-app';
    document.body.appendChild(host);
    const view = await mount(createElement(LineProducerWindow));
    host.appendChild(view.container);
    await vi.waitFor(() => {
      expect(view.container.textContent).toContain('4 eligible');
    });
    expect(buttonByText(view.container, 'Generate AI Suggestions')?.disabled).toBe(false);
    expect(view.container.textContent).toContain('AI: 1 asset');
    await click(buttonByText(view.container, 'Generate AI Suggestions'));
    await vi.waitFor(() => {
      expect(view.container.querySelector('input[aria-label="Proposed name for tex_abc123456789"]')?.value)
        .toBe('T_Oak Crate');
    });
    expect(view.container.querySelector('input[aria-label="Proposed name for Crate"]')?.value).toBe('Crate');
    expect(view.container.textContent).toContain('$0 / Local');
    await click([...view.container.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes('tex_abc123456789')));
    expect(view.container.querySelector('input[value="Metadata AI"]')).toBeTruthy();
    expect(llmCalls.some((call) => call.href.includes('action=chat') && call.body.confirmSpend === true)).toBe(true);
    expect(llmCalls.every((call) => !call.body || call.body.imageCount == null || call.body.imageCount === 0)).toBe(true);
    expect(registry).toEqual(before);
    host.remove();
  });

  it('stops visual identification when the window closes and refuses a changed model', async () => {
    const registry = JSON.parse(JSON.stringify(REGISTRY));
    let prefs = { provider: 'ollama', model: 'llava' };
    let chatSignal = null;
    let chats = 0;
    const OriginalImage = globalThis.Image;
    globalThis.Image = class {
      set src(_value) {
        this.naturalWidth = 4;
        this.naturalHeight = 4;
        queueMicrotask(() => this.onload?.());
      }
    };
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = () => ({
      fillStyle: '',
      fillRect() {},
      drawImage() {},
    });
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,cHJldmlldw==';
    vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
      const href = String(url);
      const payload = (body) => ({
        ok: true,
        json: async () => body,
        text: async () => JSON.stringify(body),
      });
      if (href.includes('/api/projects')) {
        return payload({ ok: true, project: { id: 'alpha', name: 'Alpha Project' } });
      }
      if (href.includes('/api/assets')) return payload(registry);
      if (href.includes('/api/line-producer-rules')) {
        return payload({ ok: true, projectId: 'alpha', rules: null });
      }
      if (href.includes('/api/line-producer-apply')) {
        return payload({ ok: true, projectId: 'alpha', canUndo: false, lastApply: null });
      }
      if (href.includes('action=status')) return payload({ ok: true, prefs });
      if (href.includes('action=vision-capability')) return payload({ ok: true, supportsVision: true });
      if (href.includes('action=estimate')) return payload({ ok: true, estimateId: 'est-1', estimatedUsdLabel: '$0 / Local' });
      if (href.includes('action=chat')) {
        chats += 1;
        chatSignal = options.signal;
        await new Promise((resolve, reject) => {
          options.signal?.addEventListener?.('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          }, { once: true });
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    }));

    const host = document.createElement('div');
    host.className = 'bb-app';
    document.body.appendChild(host);
    const view = await mount(createElement(LineProducerWindow));
    host.appendChild(view.container);
    await vi.waitFor(() => {
      expect(view.container.textContent).toContain('ollama / llava');
    });
    await setValue(view.container.querySelector('[aria-label="Visual identification scope"]'), 'all');
    await click(buttonByText(view.container, 'Identify Visually'));
    await vi.waitFor(() => {
      expect(buttonByText(view.container, 'Generate Proposals')?.disabled).toBe(true);
      expect(buttonByText(view.container, 'Apply Changes')?.disabled).toBe(true);
    });
    await view.unmount();
    expect(chatSignal?.aborted).toBe(true);

    prefs = { provider: 'ollama', model: 'llava' };
    chats = 0;
    const again = await mount(createElement(LineProducerWindow));
    host.appendChild(again.container);
    await vi.waitFor(() => {
      expect(again.container.textContent).toContain('ollama / llava');
    });
    prefs = { provider: 'openai', model: 'gpt-4o-mini' };
    await setValue(again.container.querySelector('[aria-label="Visual identification scope"]'), 'all');
    await click(buttonByText(again.container, 'Identify Visually'));
    await vi.waitFor(() => {
      expect(again.container.textContent).toMatch(/provider or model changed/);
    });
    expect(chats).toBe(0);
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
    globalThis.Image = OriginalImage;
    host.remove();
  });
});

describe('proposal store after an outside change', () => {
  const row = { id: 'a', name: 'Old', folder: 'Project Content/Textures' };

  it('does not propose renaming an asset back', () => {
    const store = createProposalStore();
    store.seedFromRows([row]);
    store.seedFromRows([{ ...row, name: 'Renamed Elsewhere' }]);
    expect(store.getSnapshot().a.proposedName).toBe('Renamed Elsewhere');
  });

  it('keeps the field the user edited and follows the one they did not', () => {
    const store = createProposalStore();
    store.seedFromRows([row]);
    store.setProposal('a', { ...store.getSnapshot().a, proposedFolder: 'Project Content/Textures/Props' });
    expect(store.getSnapshot().a.manual).toBe(true);
    store.setProposal('a', { proposedFolder: 'Project Content/Textures/Props' });
    store.seedFromRows([{ ...row, name: 'Renamed Elsewhere' }]);
    expect(store.getSnapshot().a).toMatchObject({
      proposedName: 'Renamed Elsewhere',
      proposedFolder: 'Project Content/Textures/Props',
    });
  });

  it('keeps a held conflict marked manual after applyGenerated', () => {
    const store = createProposalStore();
    store.seedFromRows([row]);
    store.setProposal('a', { proposedName: 'T_My Door', proposedFolder: row.folder });
    store.applyGenerated({
      a: {
        proposedName: 'T_My Door',
        proposedFolder: row.folder,
        manual: true,
        needsReview: true,
        reason: 'Visual identification needs review.',
        rule: 'Visual AI',
      },
    }, { replaceManual: true });
    expect(store.getSnapshot().a.manual).toBe(true);
    expect(store.getSnapshot().a.proposedName).toBe('T_My Door');
  });
});

describe('survivingFolder', () => {
  const removed = ['Project Content/Organized', 'Project Content/Organized/Prefabs'];

  it('climbs out of folders that Undo removed', () => {
    expect(survivingFolder('Project Content/Organized/Prefabs', removed)).toBe('Project Content');
  });

  it('keeps a folder that still exists', () => {
    expect(survivingFolder('Project Content/Meshes', removed)).toBe('Project Content/Meshes');
  });
});
