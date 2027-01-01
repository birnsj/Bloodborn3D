// @vitest-environment jsdom
/**
 * File → New Level asks before replacing an existing level and passes the chosen
 * subfolder on. The menu bar is real; the editor contexts around it are stubs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({
  createNewMap: null,
  pickSaveLevelFile: null,
  /** A context value where every unlisted member is a no-op function. */
  stub: (values = {}) => new Proxy(values, {
    get: (target, key) => (key in target ? target[key] : () => {}),
  }),
}));

vi.mock('../io/levelFileApi.js', () => {
  mocks.pickSaveLevelFile = vi.fn();
  return {
    listLevels: async () => [],
    pickOpenLevelFile: async () => ({ cancelled: true }),
    pickSaveLevelFile: mocks.pickSaveLevelFile,
  };
});
vi.mock('../editor/EditorContext.jsx', () => {
  mocks.createNewMap = vi.fn(async () => null);
  const value = mocks.stub({
    createNewMap: mocks.createNewMap,
    mode: 'edit',
    levelName: 'test-room.json',
    levels: [],
    selectedActorIds: [],
    levelSession: { kind: 'project' },
  });
  return { useEditor: () => value };
});
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({ useAssetBrowser: () => mocks.stub() }));
vi.mock('../editor/EditorSettingsContext.jsx', () => ({ useEditorSettings: () => ({ settings: {} }) }));
vi.mock('../editor/layout/LayoutContext.jsx', () => ({ useLayout: () => mocks.stub({ layout: {} }) }));
vi.mock('../ui/hoverHelp/HoverHelpContext.jsx', async (importOriginal) => ({
  ...(await importOriginal()),
  useHoverHelp: () => mocks.stub({ showHoverHelp: false }),
}));
vi.mock('../tutorials/tutorialContext.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useTutorials: () => mocks.stub(),
}));

const { AppMenuBar } = await import('../editor/layout/AppMenuBar.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('File → New Level overwrite protection', () => {
  let container;
  let root;

  const buttons = (scope) => [...scope.querySelectorAll('button')];
  const dialog = () => document.querySelector('.bb-dialog-root');

  async function click(scope, label) {
    const button = buttons(scope).find((b) => b.textContent.trim().startsWith(label));
    expect(button, `button "${label}"`).toBeTruthy();
    await act(async () => { button.click(); });
    await act(async () => {});
  }

  /** Run the menu up to the point where the picker has returned. */
  async function newLevel(picked) {
    mocks.pickSaveLevelFile.mockResolvedValueOnce({ ok: true, cancelled: false, ...picked });
    await click(container, 'File');
    await click(document, 'New Level…');
    const confirm = dialog().querySelector('.bb-btn--primary');
    await act(async () => { confirm.click(); });
    await act(async () => {});
  }

  beforeEach(async () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    mocks.createNewMap.mockClear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(h(EditorDialogProvider, null, h(AppMenuBar))); });
  });

  afterEach(async () => {
    await act(async () => { root.unmount(); });
    container.remove();
    document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
    vi.unstubAllGlobals();
  });

  it('creates nothing when Replace is cancelled', async () => {
    await newLevel({ name: 'Dungeons/crypt.json', exists: true });
    expect(dialog().textContent).toContain('“Dungeons/crypt.json” already exists');
    expect(dialog().textContent).toContain('Its checklist tasks will be cleared.');
    await click(dialog(), 'Cancel');
    expect(mocks.createNewMap).not.toHaveBeenCalled();
  });

  it('creates the level in the chosen subfolder once Replace is confirmed', async () => {
    await newLevel({ name: 'Dungeons/crypt.json', exists: true });
    await click(dialog(), 'Replace');
    expect(mocks.createNewMap).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: 'Dungeons/crypt.json' }),
    );
  });

  it('does not ask for a new file', async () => {
    await newLevel({ name: 'fresh.json', exists: false });
    expect(mocks.createNewMap).toHaveBeenCalledTimes(1);
  });
});
