// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useRef } from 'react';
import { EventEmitter } from 'node:events';
import { MaterialDefinitionEditor } from '../editor/details/MaterialDefinitionEditor.jsx';
import {
  discardAllMaterialDrafts,
  getMaterialDraft,
  saveKeptMaterialDrafts,
} from '../editor/details/materialDraftStore.js';
import {
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';
import { hasUnsavedWork } from '../editor/persistence/unsavedWork.js';
import { ensureSavedForPackage } from '../editor/packageGame/packageGameAction.js';
import { allowProjectSwitch } from '../editor/persistence/projectSwitch.js';
import { listProjectWork, trackProjectWork } from '../editor/persistence/projectWork.js';
import { canvasDoc } from '../editor/canvas/canvasStore.js';
import { useDraftUndoHotkey } from '../editor/useDraftUndoHotkey.js';
import { useEditorKeyScope } from '../editor/useEditorKeyScope.js';
import { holdKeysForDockEditor, noteDockEditorWindows } from '../editor/layout/editorWindowKeys.js';
import { handleViewportKeyDown } from '../editor/viewport/viewportKeyboard.js';
import {
  holdKeysForEditorWindow, holdKeysForOpenWindow, holdKeysForRemainingWindows,
} from '../editor/ownedMap/ownedMapKeyboardScope.js';
import { PROJECT_HEADER, setTabProject, withProjectHeader } from '../io/tabProject.js';
import { createMaterialDefinition } from '../materials/MaterialDefinition.js';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

vi.mock('../editor/materials/useOpenMaterialEditor.js', () => ({ useOpenMaterialEditor: () => () => {} }));
vi.mock('../editor/materials/MaterialInstancePanel.jsx', () => ({ MaterialInstancePanel: () => null }));
const form = vi.hoisted(() => ({ change: null, draft: null }));
vi.mock('../editor/materials/MaterialDefinitionForm.jsx', () => ({
  MaterialDefinitionForm: ({ draft, onChange }) => {
    form.draft = draft;
    form.change = onChange;
    return null;
  },
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ createNewMaterial: vi.fn(), notify: vi.fn() }),
}));
vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({ useEditorDialogs: () => ({ prompt: vi.fn() }) }));

const server = vi.hoisted(() => ({ render: false }));
vi.mock('../../vite-plugins/timelineRender.js', () => ({ isTimelineRenderRunning: () => server.render }));
vi.mock('../../vite-plugins/projectWorkspace.js', () => ({
  getActiveProject: () => ({ name: 'Second', assetsDir: 'D:/projects/second/assets' }),
}));
const { listProjectBusyReasons, projectSessionMiddleware, switchWhenIdle } = await import('../../vite-plugins/projectSessionGuard.js');

afterEach(async () => {
  await cleanupMounted();
  discardAllMaterialDrafts();
  resetAssetCloseGuardsForTests();
  canvasDoc.reset();
  setTabProject(null);
  server.render = false;
});

describe('editor windows keep their keys away from the Level', () => {
  const ACTIONS = ['deleteSelected', 'duplicateSelected', 'saveLevel', 'saveAll', 'deselectAllActors'];
  let level;
  const onKey = (e) => handleViewportKeyDown(e, level);

  beforeEach(() => {
    level = {
      mode: 'edit',
      tool: 'select',
      runtimeRef: { current: null },
      placeSessionRef: { current: null },
      dragRef: { current: null },
      selectedActorIds: ['level-actor'],
      setStatus: vi.fn(),
      setPivotEditMode: vi.fn(),
      setSelectedSurface: vi.fn(),
      setAlignReferenceSurface: vi.fn(),
      setTool: vi.fn(),
      setGeometrySelection: vi.fn(),
      setGeometryMode: vi.fn(),
      ...Object.fromEntries(ACTIONS.map((name) => [name, vi.fn()])),
    };
    window.addEventListener('keydown', onKey);
  });
  afterEach(() => window.removeEventListener('keydown', onKey));

  const root = (ref) => h('div', { ref }, h('button', { type: 'button' }, 'in editor'));
  function DraftEditor() {
    const rootRef = useRef(null);
    useDraftUndoHotkey({ rootRef, undo: null, redo: null });
    return root(rootRef);
  }
  function PlainEditor() {
    const rootRef = useRef(null);
    useEditorKeyScope(rootRef);
    return root(rootRef);
  }

  const press = async (el, key, init = {}) => {
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    });
  };

  it.each([['draft', DraftEditor], ['plain', PlainEditor]])('ignores Delete, Ctrl+D and Escape (%s)', async (_kind, Editor) => {
    const { container } = await mount(h(Editor));
    const button = container.querySelector('button');
    await press(button, 'Delete');
    await press(button, 'd', { ctrlKey: true });
    await press(button, 'Escape');
    expect(level.deleteSelected).not.toHaveBeenCalled();
    expect(level.duplicateSelected).not.toHaveBeenCalled();
    expect(level.deselectAllActors).not.toHaveBeenCalled();

    await press(document.body.appendChild(document.createElement('div')), 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);
  });

  it('treats a click on the window title tab as a click in that window', async () => {
    const frame = document.body.appendChild(document.createElement('div'));
    frame.innerHTML = '<div class="dv-groupview"><div class="tab" tabindex="0">Materials</div></div>';
    const tab = frame.querySelector('.tab');
    const { container } = await mount(h(PlainEditor));
    frame.firstChild.appendChild(container);
    const pointAt = (el) => el.dispatchEvent(new Event('pointerdown', { bubbles: true }));

    pointAt(tab);
    await press(document.body, 'Delete');
    await press(tab, 'Delete');
    expect(level.deleteSelected).not.toHaveBeenCalled();

    pointAt(document.body);
    await press(document.body, 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);
    frame.remove();
  });

  it('takes the keys as soon as a window opens, and returns them to the Level', async () => {
    const button = document.body.appendChild(document.createElement('button'));
    const viewport = document.body.appendChild(document.createElement('div'));
    const menu = document.body.appendChild(document.createElement('div'));
    menu.setAttribute('role', 'menu');
    const group = document.createElement('div');
    const panels = new Map();
    const api = { getPanel: (id) => panels.get(id) };
    const panel = { id: 'materialEditor', group: { element: group }, api: { isVisible: true } };
    const pointAt = (el) => el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const maximize = vi.fn();
    window.addEventListener('bb:toggle-pane-maximize', maximize);
    const heard = [level.deleteSelected, level.duplicateSelected, maximize, level.deselectAllActors];
    /** How many of Delete, Ctrl+D, Space and Escape reached the Level. */
    const levelKeys = async () => {
      heard.forEach((fn) => fn.mockClear());
      await press(document.body, 'Delete');
      await press(document.body, 'd', { ctrlKey: true });
      await press(document.body, ' ', { code: 'Space' });
      await press(document.body, 'Escape');
      return heard.filter((fn) => fn.mock.calls.length).length;
    };

    button.focus();
    panels.set(panel.id, panel);
    document.body.appendChild(group);
    holdKeysForDockEditor(api, panel);
    expect(document.activeElement).toBe(document.body);
    expect(await levelKeys()).toBe(0);

    pointAt(menu);
    expect(await levelKeys()).toBe(0);

    pointAt(viewport);
    expect(await levelKeys()).toBe(4);

    pointAt(group);
    expect(await levelKeys()).toBe(0);

    panels.delete(panel.id);
    expect(await levelKeys()).toBe(4);
    window.removeEventListener('bb:toggle-pane-maximize', maximize);
    for (const el of [button, viewport, menu, group]) el.remove();
  });

  it('holds the keys for a window that was just opened and is still loading', async () => {
    const viewport = document.body.appendChild(document.createElement('div'));
    const frame = document.createElement('div');
    const deleteKey = async () => {
      level.deleteSelected.mockClear();
      await press(document.body, 'Delete');
      return level.deleteSelected.mock.calls.length;
    };

    holdKeysForOpenWindow('line-producer', { opening: true });
    expect(await deleteKey()).toBe(0);

    document.body.appendChild(frame);
    const close = holdKeysForEditorWindow('line-producer', () => frame);
    expect(await deleteKey()).toBe(0);
    close();
    expect(await deleteKey()).toBe(1);

    holdKeysForOpenWindow('line-producer', { opening: true });
    viewport.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(await deleteKey()).toBe(1);

    // Already open but minimized: nothing is on screen to hold them.
    holdKeysForOpenWindow('line-producer');
    expect(await deleteKey()).toBe(1);
    for (const el of [viewport, frame]) el.remove();
  });

  it('leaves the keys with the other editor windows when one closes or minimizes', async () => {
    const viewport = document.body.appendChild(document.createElement('div'));
    const tray = document.body.appendChild(document.createElement('div'));
    tray.className = 'bb-minimized-tray';
    const [under, top] = [0, 1].map(() => document.body.appendChild(document.createElement('div')));
    const pointAt = (el) => el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const deleteKey = async () => {
      level.deleteSelected.mockClear();
      await press(document.body, 'Delete');
      return level.deleteSelected.mock.calls.length;
    };
    const closeUnder = holdKeysForEditorWindow('line-producer', () => under);
    const closeTop = holdKeysForEditorWindow('modular-pieces', () => top);

    pointAt(top);
    closeTop();
    expect(await deleteKey()).toBe(0);
    pointAt(tray);
    expect(await deleteKey()).toBe(0);

    pointAt(viewport);
    expect(await deleteKey()).toBe(1);
    // Closed from its toolbar button, which is outside every window.
    holdKeysForRemainingWindows();
    expect(await deleteKey()).toBe(0);

    closeUnder();
    expect(await deleteKey()).toBe(1);
    for (const el of [viewport, tray, under, top]) el.remove();
  });

  it('counts windows restored by a saved layout without giving them the keys', async () => {
    const group = document.body.appendChild(document.createElement('div'));
    const panel = {
      id: 'materialEditor',
      group: { element: group, api: { location: { type: 'floating' } } },
      api: { isVisible: true },
    };
    let open = true;
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    noteDockEditorWindows({ getPanel: (id) => (open && id === panel.id ? panel : undefined) });

    await press(document.body, 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);
    group.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await press(document.body, 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);

    open = false;
    await press(document.body, 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(2);
    group.remove();
  });

  it.each(['bb-float-minimized', 'is-minimized'])('gives the keys back when a clicked window is minimized (%s)', async (hidden) => {
    const { container } = await mount(h(PlainEditor));
    const button = container.querySelector('button');
    button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await press(document.body, 'Delete');
    expect(level.deleteSelected).not.toHaveBeenCalled();

    container.classList.add(hidden);
    await press(document.body, 'Delete');
    expect(level.deleteSelected).toHaveBeenCalledTimes(1);
  });

  it('still passes plain Ctrl+S on to the Level, as these editors did before', async () => {
    const { container } = await mount(h(DraftEditor));
    await press(container.querySelector('button'), 's', { ctrlKey: true });
    expect(level.saveLevel).toHaveBeenCalledTimes(1);
  });
});

describe('material edits made in Details', () => {
  const oak = createMaterialDefinition({ id: 'mat_oak', name: 'Oak', roughness: 0.5 });
  const pine = createMaterialDefinition({ id: 'mat_pine', name: 'Pine', roughness: 0.5 });
  let disk;
  const getDefinition = async (id) => disk[id] || null;
  const saveDefinition = vi.fn(async (id, payload) => { disk[id] = payload; return payload; });
  const view = (materialId) => h(MaterialDefinitionEditor, {
    materialId,
    getMaterialDefinition: getDefinition,
    saveMaterialDefinition: saveDefinition,
  });

  beforeEach(() => {
    disk = { mat_oak: oak, mat_pine: pine };
    saveDefinition.mockClear();
  });

  const edit = async (roughness) => {
    await act(async () => { form.change({ ...form.draft, roughness }); });
  };

  it('stay with the material while another is shown, and are saved by Save All', async () => {
    const first = await mount(view('mat_oak'));
    await edit(0.9);
    await first.unmount();
    expect(hasUnsavedWork()).toBe(true);

    const other = await mount(view('mat_pine'));
    expect(form.draft.roughness).toBe(0.5);
    await other.unmount();

    const again = await mount(view('mat_oak'));
    expect(form.draft.roughness).toBe(0.9);
    await again.unmount();

    // Renamed elsewhere meanwhile: the rename survives the save.
    disk.mat_oak = { ...oak, name: 'Old oak' };
    await act(async () => { await saveKeptMaterialDrafts(); });
    expect(disk.mat_oak).toMatchObject({ name: 'Old oak', roughness: 0.9 });
    expect(getMaterialDraft('mat_oak')).toBeNull();
  });

  it('are dropped by Cancel, and by Save All when the material has been deleted', async () => {
    const { container } = await mount(view('mat_oak'));
    await edit(0.9);
    const cancel = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
    await act(async () => { cancel.click(); });
    expect(getMaterialDraft('mat_oak')).toBeNull();
    expect(form.draft.roughness).toBe(0.5);

    await edit(0.8);
    delete disk.mat_oak;
    await act(async () => { await saveKeptMaterialDrafts(); });
    expect(saveDefinition).not.toHaveBeenCalled();
    expect(getMaterialDraft('mat_oak')).toBeNull();
  });
});

describe('unsaved editor work before packaging', () => {
  it('saves what it can and names what it cannot', async () => {
    let prefabDirty = true;
    registerAssetCloseGuard('prefabEditor', {
      label: 'Prefab', isDirty: () => prefabDirty, save: async () => { prefabDirty = false; },
    });
    registerAssetCloseGuard('imageEditor', { label: 'Image', canSave: false, isDirty: () => true });
    expect(hasUnsavedWork()).toBe(true);
    const alert = vi.fn();

    const ok = await ensureSavedForPackage({
      isDirty: false,
      confirm: async () => true,
      saveAll: async () => { prefabDirty = false; return { errors: [] }; },
      alert,
      settle: async () => {},
    });

    expect(ok).toBe(false);
    expect(alert.mock.calls[0][0]).toContain('Image');
    expect(alert.mock.calls[0][0]).not.toContain('Prefab');
  });
});

describe('switching projects', () => {
  const ask = (overrides = {}) => {
    const deps = {
      actionLabel: 'Open another project',
      confirmDiscardChanges: vi.fn(async () => true),
      alert: vi.fn(),
      unsavedClose: vi.fn(async () => 'cancel'),
      fetchBusy: vi.fn(async () => []),
      settle: async () => {},
      ...overrides,
    };
    return { deps, result: allowProjectSwitch(deps) };
  };

  it('is refused, before anything is asked, while an AI flow or the server is still writing', async () => {
    let finish;
    const work = trackProjectWork('Meshy auto-rig', () => new Promise((resolve) => { finish = resolve; }));
    const flow = ask({ fetchBusy: async () => ['A video render'] });
    expect(await flow.result).toBe(false);
    expect(flow.deps.alert.mock.calls[0][0]).toContain('Meshy auto-rig, A video render');
    expect(flow.deps.confirmDiscardChanges).not.toHaveBeenCalled();
    finish();
    await work;
    expect(listProjectWork()).toEqual([]);
    expect(await ask().result).toBe(true);
  });

  it('stops when an unsaved editor is cancelled', async () => {
    const discard = vi.fn();
    registerAssetCloseGuard('prefabEditor', { label: 'Prefab', isDirty: () => true, save: vi.fn(), discard });
    installAssetClosePrompt(async () => 'cancel');
    expect(await ask().result).toBe(false);
    expect(discard).not.toHaveBeenCalled();
  });

  it('asks about drafts that have no window open', async () => {
    await import('../editor/canvas/canvasFiles.js');
    canvasDoc.apply('Rename', (doc) => ({ ...doc, name: 'Edited' }));
    const flow = ask();
    expect(await flow.result).toBe(false);
    expect(flow.deps.unsavedClose.mock.calls[0][0]).toContain('Canvas');
  });
});

describe('the dev server keeps writes in their own project', () => {
  const request = (method, url, project) => ({
    method,
    url,
    headers: project ? { [PROJECT_HEADER.toLowerCase()]: encodeURIComponent(project) } : {},
  });
  const response = () => Object.assign(new EventEmitter(), {
    setHeader: vi.fn(),
    end: vi.fn(function end(body) { this.body = JSON.parse(body); }),
  });
  const run = (req) => {
    const res = response();
    const next = vi.fn();
    projectSessionMiddleware(req, res, next);
    return { res, next };
  };

  it('names the tab project on writes to its own API only', () => {
    setTabProject({ assetsDir: 'D:/projects/first/assets' });
    const sent = withProjectHeader('/api/assets?action=save', { method: 'POST' }, 'http://localhost');
    expect(sent.headers.get(PROJECT_HEADER)).toBe(encodeURIComponent('D:/projects/first/assets'));
    const read = { method: 'GET' };
    expect(withProjectHeader('/api/assets', read, 'http://localhost')).toBe(read);
    const remote = { method: 'POST' };
    expect(withProjectHeader('https://example.com/api/x', remote, 'http://localhost')).toBe(remote);
  });

  it('refuses a write made for a project that is no longer active', () => {
    const stale = run(request('POST', '/assets?action=save', 'D:/projects/first/assets'));
    expect(stale.next).not.toHaveBeenCalled();
    expect(stale.res.statusCode).toBe(409);
    expect(stale.res.body.code).toBe('PROJECT_CHANGED');

    const current = run(request('POST', '/assets?action=save', 'D:/projects/second/assets'));
    expect(current.next).toHaveBeenCalled();
    current.res.emit('finish');
    expect(run(request('GET', '/assets', 'D:/projects/first/assets')).next).toHaveBeenCalled();
  });

  it('will not switch while a write or a render is running', async () => {
    const writing = run(request('POST', '/openart?action=import'));
    const apply = vi.fn();
    expect(await listProjectBusyReasons({ waitMs: 0 })).toHaveLength(1);
    writing.res.emit('finish');
    writing.res.emit('close');
    expect(await listProjectBusyReasons({ waitMs: 0 })).toEqual([]);

    server.render = true;
    await expect(switchWhenIdle(apply)).rejects.toMatchObject({ code: 'PROJECT_BUSY' });
    expect(apply).not.toHaveBeenCalled();

    server.render = false;
    await switchWhenIdle(async () => {
      expect(run(request('POST', '/assets?action=save')).res.body.code).toBe('PROJECT_SWITCHING');
    });
  });
});
