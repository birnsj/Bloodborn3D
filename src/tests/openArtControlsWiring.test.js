// @vitest-environment jsdom
/**
 * OpenArt generation controls (center column of Asset Generation), rendered for real with
 * the stores live and only the network-facing calls replaced by spies. Pins what the
 * user sees and what each control does: connect on mount, mode / model selects, prompt
 * templates, tiling, Project Art references, region menu, reference upload, save prompt,
 * and the spend-approval gate on Generate.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import {
  buttonByText,
  cleanupMounted,
  click,
  mount,
  setValue,
} from './helpers/reactTestUtils.js';

const fake = vi.hoisted(() => ({
  notify: null,
  setStatus: null,
  confirm: null,
  openFromEvent: null,
  connect: null,
  login: null,
  estimate: null,
  generate: null,
  setMode: null,
  setModel: null,
  upload: null,
  createPrompt: null,
  updateItem: null,
  openFolder: null,
  selectOnly: null,
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({ notify: fake.notify, setStatus: fake.setStatus }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspace: vi.fn() }),
}));

vi.mock('../editor/canvas/useSendToWhiteboard.js', () => ({
  useSendToWhiteboard: () => ({
    sendArt: vi.fn(),
    sendUrl: vi.fn(),
    sendTexture: vi.fn(),
    artMenuItem: () => ({
      id: 'send-whiteboard',
      label: 'Send to Whiteboard',
      disabled: false,
      onSelect: () => {},
    }),
    urlMenuItem: () => ({
      id: 'send-whiteboard',
      label: 'Send to Whiteboard',
      disabled: false,
      onSelect: () => {},
    }),
    textureMenuItem: () => ({
      id: 'send-whiteboard',
      label: 'Send to Whiteboard',
      disabled: false,
      onSelect: () => {},
    }),
  }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: fake.confirm }),
}));

vi.mock('../ui/contextMenu/EditorContextMenu.jsx', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, useEditorContextMenu: () => ({ openFromEvent: fake.openFromEvent }) };
});

vi.mock('../io/openArtClient.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, uploadOpenArtReference: (...args) => fake.upload(...args) };
});

vi.mock('../editor/openart/openArtUiStore.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    openArtConnect: (...a) => fake.connect(...a),
    openArtLogin: (...a) => fake.login(...a),
    openArtEstimate: (...a) => fake.estimate(...a),
    openArtGenerate: (...a) => fake.generate(...a),
    openArtSetMode: (...a) => fake.setMode(...a),
    openArtSetModel: (...a) => fake.setModel(...a),
  };
});

vi.mock('../editor/projectArt/projectArtStore.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    projectArtCreatePrompt: (...a) => fake.createPrompt(...a),
    projectArtUpdateItem: (...a) => fake.updateItem(...a),
    openFolder: (...a) => fake.openFolder(...a),
    selectOnly: (...a) => fake.selectOnly(...a),
  };
});

import { OpenArtControls } from '../editor/openart/OpenArtControls.jsx';
import {
  __testSetOpenArtUiState,
  getOpenArtUiState,
  openArtResetSession,
} from '../editor/openart/openArtUiStore.js';
import {
  __testResetAiAssetsUi,
  addGenerationReferences,
  getAiAssetsUiState,
  setGenerationOrigin,
  setSelectedRegion,
} from '../editor/aiAssets/aiAssetsUiStore.js';

const MODELS = [{
  id: 'nano-banana-2',
  displayName: 'Nano Banana 2',
  modes: {
    image: ['text2image', 'image2image'],
    video: ['text2video', 'image2video'],
  },
}];

function connectedState(patch = {}) {
  return {
    status: { ok: true },
    phase: 'ready',
    models: MODELS,
    modelId: 'nano-banana-2',
    mode: 'text2image',
    ...patch,
  };
}

async function setStores(patch) {
  await act(async () => { __testSetOpenArtUiState(patch); });
}

async function render() {
  return mount(h(OpenArtControls));
}

function fieldByCaption(container, caption, selector) {
  const label = [...container.querySelectorAll('label.bb-field')]
    .find((l) => l.querySelector('.bb-field-caption')?.textContent.trim() === caption);
  return label ? label.querySelector(selector) : null;
}

const promptBox = (c) => fieldByCaption(c, 'Prompt', 'textarea');
const templateSelect = (c) => fieldByCaption(c, 'Template', 'select');

beforeEach(() => {
  fake.notify = vi.fn();
  fake.setStatus = vi.fn();
  fake.confirm = vi.fn(async () => true);
  fake.openFromEvent = vi.fn();
  fake.connect = vi.fn(async () => {});
  fake.login = vi.fn(async () => ({ message: 'Finish login' }));
  fake.estimate = vi.fn(async () => ({ totalCredits: 7 }));
  fake.generate = vi.fn(async () => {});
  fake.setMode = vi.fn(async () => {});
  fake.setModel = vi.fn(async () => {});
  fake.upload = vi.fn(async () => ({ absolutePath: 'C:/stage/ref.png', stagingId: 'stg_ref' }));
  fake.createPrompt = vi.fn(async () => ({ promptId: 'prompt_9' }));
  fake.updateItem = vi.fn(async () => ({}));
  fake.openFolder = vi.fn(async () => {});
  fake.selectOnly = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:ref');
  URL.revokeObjectURL = vi.fn();
  __testResetAiAssetsUi();
  openArtResetSession();
});

afterEach(async () => {
  await cleanupMounted();
  openArtResetSession();
  __testResetAiAssetsUi();
});

describe('OpenArt controls — status and connection', () => {
  it('connects once on mount and shows the connection state and credits', async () => {
    await setStores(connectedState({ lastCredits: 1234 }));
    const view = await render();
    expect(fake.connect).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('.bb-openart__pill').textContent).toContain('Connected');
    expect(view.container.textContent).toContain('1,234 credits');
    await view.rerender(h(OpenArtControls));
    expect(fake.connect).toHaveBeenCalledTimes(1);
  });

  it('shows the not-authenticated state with a Log in button, and the error banner', async () => {
    await setStores({
      status: { ok: false },
      errorCode: 'AUTH_FAILED',
      error: 'Please log in',
    });
    const view = await render();
    expect(view.container.querySelector('.bb-openart__pill').textContent).toContain('Not authenticated');
    expect(view.container.querySelector('[role="alert"]').textContent).toBe('[AUTH_FAILED] Please log in');
    await click(buttonByText(view.container, 'Log in'));
    expect(fake.login).toHaveBeenCalledTimes(1);
    await act(async () => {});
    expect(fake.notify).toHaveBeenCalledWith('Finish login');
  });

  it('Refresh reconnects; the CLI-missing state has no Log in button', async () => {
    await setStores({ status: { ok: false }, errorCode: 'CLI_MISSING', error: 'no cli' });
    const view = await render();
    expect(view.container.querySelector('.bb-openart__pill').textContent).toContain('CLI missing');
    expect(buttonByText(view.container, 'Log in')).toBeNull();
    await click(buttonByText(view.container, 'Refresh'));
    expect(fake.connect).toHaveBeenCalledTimes(2);
  });
});

describe('OpenArt controls — mode and model', () => {
  it('lists catalog modes and models; changing them calls the store', async () => {
    await setStores(connectedState());
    const view = await render();
    const mode = fieldByCaption(view.container, 'Mode', 'select');
    const options = [...mode.querySelectorAll('option')].map((o) => o.value);
    expect(options).toEqual(expect.arrayContaining(['text2image', 'image2image', 'text2video', 'image2video']));
    await setValue(mode, 'image2image');
    expect(fake.setMode).toHaveBeenCalledWith('image2image');
    const model = fieldByCaption(view.container, 'Model', 'select');
    expect([...model.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Nano Banana 2']);
    await setValue(model, 'nano-banana-2');
    expect(fake.setModel).toHaveBeenCalledWith('nano-banana-2');
  });

  it('warns that Generate is blocked for a mode the CLI cannot submit', async () => {
    await setStores(connectedState({ mode: 'text2image' }));
    const view = await render();
    expect(view.container.textContent).not.toContain('Generate is blocked');
    await setStores({ mode: 'nonexistent-mode' });
    expect(view.container.textContent).toContain('Generate is blocked');
  });
});

describe('OpenArt controls — prompt, templates and tiling', () => {
  it('typing a prompt writes it to the store and shows the final prompt preview', async () => {
    await setStores(connectedState());
    const view = await render();
    expect(view.container.querySelector('.bb-openart__final-prompt')).toBeNull();
    await setValue(promptBox(view.container), 'a mossy stone wall');
    expect(getOpenArtUiState().prompt).toBe('a mossy stone wall');
    expect(view.container.querySelector('.bb-openart__final-prompt-text').textContent)
      .toContain('a mossy stone wall');
  });

  it('Tile Horizontal / Vertical update the composition and the final prompt; hidden for video modes', async () => {
    await setStores(connectedState({ prompt: 'bricks' }));
    const view = await render();
    const before = view.container.querySelector('.bb-openart__final-prompt-text').textContent;
    const tileH = view.container.querySelectorAll('.bb-openart__tiling input')[0];
    await click(tileH);
    expect(getAiAssetsUiState().promptComposition.tileHorizontal).toBe(true);
    const after = view.container.querySelector('.bb-openart__final-prompt-text').textContent;
    expect(after).not.toBe(before);
    expect(after.length).toBeGreaterThan(before.length);
    await setStores({ mode: 'text2video' });
    expect(view.container.querySelector('.bb-openart__tiling')).toBeNull();
  });

  it('Compose Prompt fills the prompt from the selected template and shows the banner', async () => {
    await setStores(connectedState());
    const view = await render();
    expect(templateSelect(view.container).value).toBe('environment_concept');
    await click(buttonByText(view.container, 'Compose Prompt'));
    expect(getOpenArtUiState().prompt.trim().length).toBeGreaterThan(10);
    expect(fake.notify).toHaveBeenCalledWith('Prompt composed from template');
    expect(view.container.querySelector('.bb-openart__banner').textContent)
      .toContain('Prompt composed from template');
  });

  it('instructions are included in the composed prompt', async () => {
    await setStores(connectedState());
    const view = await render();
    const instr = fieldByCaption(view.container, 'Instructions (optional)', 'textarea');
    await setValue(instr, 'with a cracked archway');
    await click(buttonByText(view.container, 'Compose Prompt'));
    expect(getOpenArtUiState().prompt).toContain('cracked archway');
  });

  it('changing the template stores the choice and composes; an edited prompt asks first', async () => {
    await setStores(connectedState());
    const view = await render();
    await setValue(templateSelect(view.container), 'wall_texture');
    expect(getAiAssetsUiState().selectedPromptTemplateId).toBe('wall_texture');
    expect(fake.confirm).not.toHaveBeenCalled();
    const composed = getOpenArtUiState().prompt;
    expect(composed.length).toBeGreaterThan(10);

    // Edit by hand, then switch template: the user is asked before it is replaced.
    await setValue(promptBox(view.container), 'my own words');
    // Hand edits drop the banner (the prompt is no longer the template's).
    expect(view.container.querySelector('.bb-openart__banner')).toBeNull();
    fake.confirm.mockResolvedValueOnce(false);
    await setValue(templateSelect(view.container), 'floor_texture');
    expect(fake.confirm).toHaveBeenCalledTimes(1);
    expect(fake.confirm.mock.calls[0][0]).toContain('Replace your edited prompt');
    expect(fake.confirm.mock.calls[0][1]).toMatchObject({ confirmLabel: 'Replace', cancelLabel: 'Keep edits' });
    expect(getOpenArtUiState().prompt).toBe('my own words');

    fake.confirm.mockResolvedValueOnce(true);
    await setValue(templateSelect(view.container), 'ceiling_texture');
    expect(getOpenArtUiState().prompt).not.toBe('my own words');
  });

  it('the Character template shows pose / include-objects options that feed the composition', async () => {
    await setStores(connectedState());
    const view = await render();
    expect(view.container.querySelector('.bb-openart__character-options')).toBeNull();
    await setValue(templateSelect(view.container), 'character');
    const opts = view.container.querySelector('.bb-openart__character-options');
    expect(opts).not.toBeNull();
    await setValue(opts.querySelector('select'), 't-pose');
    expect(getAiAssetsUiState().promptComposition.characterPose).toBe('t-pose');
    await click(opts.querySelector('input[type="checkbox"]'));
    expect(getAiAssetsUiState().promptComposition.includeObjects).toBe(false);
  });

  it('Save Prompt is disabled without a prompt, then saves it to Project Art', async () => {
    await setStores(connectedState());
    const view = await render();
    expect(buttonByText(view.container, 'Save Prompt').disabled).toBe(true);
    await setValue(promptBox(view.container), 'a lantern');
    await click(buttonByText(view.container, 'Save Prompt'));
    expect(fake.createPrompt).toHaveBeenCalledTimes(1);
    expect(fake.createPrompt.mock.calls[0][0]).toMatchObject({
      name: 'Environment Concept (Interior) prompt',
      promptText: 'a lantern',
      assetCategory: 'environment_concept',
      category: 'other',
      itemIds: [],
    });
    expect(fake.setStatus).toHaveBeenCalledWith('Prompt saved to Project Art');
  });

  it('Save Prompt links the source item when the prompt came from a Project Art handoff', async () => {
    await setStores(connectedState({ prompt: 'carved frieze' }));
    await act(async () => {
      setGenerationOrigin({ sourceItemId: 'item_5', promptTemplateId: 'wall_texture' });
    });
    const view = await render();
    await click(buttonByText(view.container, 'Save Prompt'));
    expect(fake.createPrompt.mock.calls[0][0]).toMatchObject({ itemIds: ['item_5'], assetCategory: 'wall_texture' });
    expect(fake.updateItem).toHaveBeenCalledWith('item_5', { generationPrompt: 'carved frieze' });
  });
});

describe('OpenArt controls — Project Art references and region', () => {
  it('shows the reference tray and its right-click menu (Open in Library / Remove)', async () => {
    await setStores(connectedState());
    await act(async () => {
      addGenerationReferences([{ id: 'r1', title: 'Gate', relativePath: 'Env/gate.png' }]);
    });
    const view = await render();
    expect(view.container.textContent).toContain('Project Art references (1)');
    const thumb = view.container.querySelector('.bb-openart__library-ref-thumb');
    expect(thumb.getAttribute('title')).toBe('Gate');
    await act(async () => {
      thumb.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const items = fake.openFromEvent.mock.calls[0][1];
    expect(items.map((i) => i.id)).toEqual(['open', 'send-whiteboard', 'remove']);

    await act(async () => { await items.find((i) => i.id === 'open').onSelect(); });
    expect(getAiAssetsUiState().section).toBe('concepts');
    expect(fake.openFolder).toHaveBeenCalledWith('Env');
    expect(fake.selectOnly).toHaveBeenCalledWith('r1');
    expect(fake.setStatus).toHaveBeenCalledWith('Opened “Gate” in library');

    await act(async () => { items.find((i) => i.id === 'remove').onSelect(); });
    expect(getAiAssetsUiState().generationReferences).toEqual([]);
    expect(fake.setStatus).toHaveBeenCalledWith('Removed “Gate” from tray');
    // Empty tray is hidden (Meshy-style) — only the Reference image stage remains.
    expect(view.container.textContent).not.toContain('Project Art references');
  });

  it('shows the selected region, edits its note, and Clear Region from the menu', async () => {
    await setStores(connectedState());
    await act(async () => {
      setSelectedRegion({
        itemId: 'it1', relativePath: 'Env/gate.png', title: 'Gate', x: 0.1, y: 0.2, width: 0.5, height: 0.4,
      });
    });
    const view = await render();
    expect(view.container.querySelector('.bb-openart__template-region').textContent)
      .toContain('Selected region: Gate');
    const note = view.container.querySelector('.bb-openart__template-region-meta input');
    await setValue(note, 'carved frieze');
    expect(getAiAssetsUiState().selectedRegion.description).toBe('carved frieze');

    const thumb = view.container.querySelector('.bb-openart__region-thumb');
    await act(async () => {
      thumb.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const items = fake.openFromEvent.mock.calls.at(-1)[1];
    expect(items.map((i) => i.id)).toEqual(['send-whiteboard', 'clear-region']);
    const clear = items.find((i) => i.id === 'clear-region');
    expect(clear.label).toBe('Clear Region');
    await act(async () => { clear.onSelect(); });
    expect(getAiAssetsUiState().selectedRegion).toBeNull();
    expect(fake.setStatus).toHaveBeenCalledWith('Cleared selected region');
    expect(view.container.querySelector('.bb-openart__template-region')).toBeNull();
  });
});

describe('OpenArt controls — reference image', () => {
  it('always shows the Meshy-style stage at the top (optional in text modes)', async () => {
    await setStores(connectedState());
    const view = await render();
    const ref = view.container.querySelector('.bb-openart__ref-field');
    expect(ref).not.toBeNull();
    expect(view.container.textContent).toMatch(/optional for this mode/i);
    expect(view.container.textContent).not.toContain('Project Art references');
    const scroll = view.container.querySelector('.bb-openart-controls__scroll');
    const mode = [...scroll.querySelectorAll('.bb-field-caption')]
      .find((el) => el.textContent === 'Mode');
    expect(mode).toBeTruthy();
    expect(
      ref.compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(view.container.querySelector('.bb-openart__ref-stage')).toBeTruthy();
    expect(buttonByText(view.container, 'Import Image…')).toBeTruthy();

    await setStores({ mode: 'image2image' });
    expect(view.container.textContent).not.toMatch(/optional for this mode/i);
    expect(view.container.querySelector('.bb-openart__ref-field')).toBeTruthy();
  });

  it('uploads a picked file, shows it, and switches a text mode to its image mode', async () => {
    await setStores(connectedState({ mode: 'text2image' }));
    const view = await render();
    const input = view.container.querySelector('.bb-openart__ref-field input[type="file"]');
    const file = new File(['x'], 'ref.png', { type: 'image/png' });
    await act(async () => {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(fake.upload).toHaveBeenCalledWith(file);
    expect(getOpenArtUiState()).toMatchObject({
      referenceFileName: 'ref.png',
      referenceStagingPath: 'C:/stage/ref.png',
      referenceStagingId: 'stg_ref',
    });
    expect(fake.setMode).toHaveBeenCalledWith('image2image');
    expect(fake.setStatus).toHaveBeenCalledWith('Reference ready: ref.png');
    expect(view.container.querySelector('.bb-openart__ref-stage img').getAttribute('src')).toBe('blob:ref');
  });

  it('reports an upload failure and Remove clears the reference', async () => {
    await setStores(connectedState({ mode: 'image2image' }));
    const view = await render();
    fake.upload.mockRejectedValueOnce(new Error('upload failed'));
    const input = view.container.querySelector('input[type="file"]');
    await act(async () => {
      Object.defineProperty(input, 'files', { value: [new File(['x'], 'bad.png')], configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(fake.notify).toHaveBeenCalledWith('upload failed');

    await setStores({ referenceFileName: 'ok.png', referenceStagingPath: 'C:/s/ok.png', referenceStagingId: 'stg_ok' });
    await act(async () => {
      view.container.querySelector('.bb-openart__ref-stage img')
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const clear = fake.openFromEvent.mock.calls.at(-1)[1].find((i) => i.id === 'clear-ref');
    expect(clear.label).toBe('Remove Reference');
    await act(async () => { clear.onSelect(); });
    expect(getOpenArtUiState()).toMatchObject({
      referenceFileName: null,
      referenceStagingPath: null,
      referenceStagingId: null,
    });
  });

  it('right-click on the reference offers Select Region and Remove Reference', async () => {
    await setStores(connectedState({
      mode: 'image2image', referenceFileName: 'a.png', referenceStagingPath: 'C:/s/a.png', referenceStagingId: 'stg_a',
    }));
    const view = await render();
    await act(async () => {
      view.container.querySelector('.bb-openart__ref-stage img')
        .dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    const items = fake.openFromEvent.mock.calls.at(-1)[1];
    expect(items.map((i) => i.id)).toEqual([
      'select-region', 'open-preview', 'send-whiteboard', 'clear-ref',
    ]);
    const clear = items.find((i) => i.id === 'clear-ref');
    expect(clear.label).toBe('Remove Reference');
    await act(async () => { clear.onSelect(); });
    expect(getOpenArtUiState().referenceFileName).toBeNull();
  });

  it('shows a Select Region hint and wires double-click on the reference stage', async () => {
    await setStores(connectedState({
      mode: 'image2image',
      referenceFileName: 'a.png',
      referenceStagingPath: 'C:/s/a.png',
      referenceStagingId: 'stg_a',
    }));
    const view = await render();
    expect(view.container.textContent).toMatch(/Select Region/);
    const img = view.container.querySelector('.bb-openart__ref-stage img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('title')).toMatch(/Select Region/i);
  });
});

describe('OpenArt controls — Estimate and Generate', () => {
  it('Estimate needs connection and a prompt; it reports credits', async () => {
    await setStores(connectedState());
    const view = await render();
    expect(buttonByText(view.container, 'Estimate').disabled).toBe(true);
    await setValue(promptBox(view.container), 'a door');
    expect(buttonByText(view.container, 'Estimate').disabled).toBe(false);
    await click(buttonByText(view.container, 'Estimate'));
    expect(fake.estimate).toHaveBeenCalledTimes(1);
    expect(fake.setStatus).toHaveBeenCalledWith('OpenArt estimate: 7 credits');
  });

  it('Estimate for an image mode stays disabled until a reference is staged', async () => {
    await setStores(connectedState({ mode: 'image2image', prompt: 'x' }));
    const view = await render();
    expect(buttonByText(view.container, 'Estimate').disabled).toBe(true);
    await setStores({ referenceStagingPath: 'C:/s/a.png' });
    expect(buttonByText(view.container, 'Estimate').disabled).toBe(false);
  });

  it('Generate stays disabled until estimated, and shows the estimated cost', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'idle' }));
    const view = await render();
    expect(buttonByText(view.container, 'Generate…').disabled).toBe(true);
    await setStores({ phase: 'estimated', estimate: { totalCredits: 12, costConfig: { size: '2k' } } });
    expect(buttonByText(view.container, 'Generate…').disabled).toBe(false);
    expect(view.container.querySelector('.bb-openart__credits').textContent).toBe('12 credits');
    expect(view.container.querySelector('.bb-openart__config').textContent).toBe('size=2k');
  });

  it('Generate asks for spend approval with the final prompt, and cancelling submits nothing', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'estimated', estimate: { totalCredits: 12 } }));
    const view = await render();
    fake.confirm.mockResolvedValueOnce(false);
    await click(buttonByText(view.container, 'Generate…'));
    expect(fake.estimate).not.toHaveBeenCalled();
    expect(fake.confirm).toHaveBeenCalledTimes(1);
    const [message, options] = fake.confirm.mock.calls[0];
    expect(message).toContain('Spend 12 OpenArt credits to generate this image?');
    expect(message).toContain('Final submitted prompt:\na door');
    expect(options).toMatchObject({ title: 'Approve OpenArt spend', confirmLabel: 'Spend 12 credits', tone: 'warning' });
    expect(fake.generate).not.toHaveBeenCalled();
    expect(fake.setStatus).toHaveBeenCalledWith('OpenArt generation cancelled');
  });

  it('approving submits with confirmSpend and reports completion; errors are surfaced', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'estimated', estimate: { totalCredits: 12 } }));
    const view = await render();
    await click(buttonByText(view.container, 'Generate…'));
    expect(fake.generate).toHaveBeenCalledWith({ confirmSpend: true });
    expect(fake.setStatus).toHaveBeenCalledWith('OpenArt generation submitted…');
    expect(fake.setStatus).toHaveBeenCalledWith('OpenArt generation complete');

    fake.generate.mockRejectedValueOnce(new Error('boom'));
    await click(buttonByText(view.container, 'Generate…'));
    expect(fake.notify).toHaveBeenCalledWith('boom');
  });

  it('a spent estimate (completed / failed run) is re-estimated before the next Generate', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'completed', estimate: { totalCredits: 12 } }));
    const view = await render();
    await click(buttonByText(view.container, 'Generate…'));
    expect(fake.estimate).toHaveBeenCalledTimes(1);
    expect(fake.confirm).toHaveBeenCalledTimes(1);
    expect(fake.generate).toHaveBeenCalledTimes(1);
  });

  it('a failed re-estimate stops before any confirmation', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'failed', estimate: { totalCredits: 12 } }));
    const view = await render();
    fake.estimate.mockRejectedValueOnce(new Error('no estimate'));
    await click(buttonByText(view.container, 'Generate…'));
    expect(fake.notify).toHaveBeenCalledWith('no estimate');
    expect(fake.confirm).not.toHaveBeenCalled();
    expect(fake.generate).not.toHaveBeenCalled();
  });

  it('the Generate button reads "Generating…" while submitting', async () => {
    await setStores(connectedState({ prompt: 'a door', phase: 'submitting', estimate: { totalCredits: 12 } }));
    const view = await render();
    expect(buttonByText(view.container, 'Generating…')).not.toBeNull();
  });
});
