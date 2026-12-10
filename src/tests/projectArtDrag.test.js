import { describe, expect, it } from 'vitest';
import {
  PROJECT_ART_GDRIVE_DRAG_MIME,
  PROJECT_ART_ITEMS_DRAG_MIME,
  artDragItemIds,
  artItemFolder,
  filterCollectionEligibleIds,
  hasProjectArtDriveDrag,
  hasProjectArtItemsDrag,
  listArtItemsForFolderDrop,
  planArtFolderMove,
  readProjectArtItemIds,
  resolveDroppedProjectArtItems,
  setProjectArtItemsDragData,
} from '../editor/projectArt/projectArtDrag.js';
import { projectArtPanelFiles } from './helpers/projectArtPanelSource.js';

function fakeDataTransfer(seed = {}) {
  const store = { ...seed };
  return {
    types: Object.keys(store),
    effectAllowed: 'none',
    setData(type, value) {
      store[type] = String(value);
      this.types = Object.keys(store);
    },
    getData(type) {
      return store[type] || '';
    },
  };
}

describe('projectArtDrag', () => {
  it('drags multi-selection when the dragged tile is selected', () => {
    expect(artDragItemIds(['a', 'b', 'c'], 'b')).toEqual(['a', 'b', 'c']);
    expect(artDragItemIds(['a', 'b'], 'z')).toEqual(['z']);
    expect(artDragItemIds([], 'a')).toEqual(['a']);
  });

  it('round-trips item ids through the drag mime', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['art_1', 'art_2', 'art_1']);
    expect(hasProjectArtItemsDrag(dt)).toBe(true);
    expect(hasProjectArtDriveDrag(dt)).toBe(false);
    expect(dt.getData(PROJECT_ART_ITEMS_DRAG_MIME)).toContain('art_1');
    expect(readProjectArtItemIds(dt)).toEqual(['art_1', 'art_2']);
  });

  it('marks Drive drags so folder drop cursors can show copy', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['drive_1'], { includesDrive: true });
    expect(hasProjectArtDriveDrag(dt)).toBe(true);
    expect(dt.getData(PROJECT_ART_GDRIVE_DRAG_MIME)).toBe('1');
  });

  it('filters Drive / read-only items out of collection drops', () => {
    const items = [
      { id: 'local', title: 'Local' },
      { id: 'drive', title: 'Drive', source: 'gdrive' },
      { id: 'ro', title: 'RO', readOnly: true },
    ];
    expect(filterCollectionEligibleIds(['local', 'drive', 'ro', 'missing'], items)).toEqual(['local']);
  });

  it('merges local library and Drive cache for folder-drop lookup', () => {
    const merged = listArtItemsForFolderDrop({
      library: { items: [{ id: 'local', title: 'L' }] },
      externalItemsById: {
        drive: { id: 'drive', title: 'D', source: 'gdrive', driveFileId: 'file_1' },
      },
    });
    expect(merged.map((i) => i.id).sort()).toEqual(['drive', 'local']);
  });

  it('resolves dropped gallery ids for reference / tray targets', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['local', 'drive', 'missing']);
    const items = resolveDroppedProjectArtItems(dt, {
      library: { items: [{ id: 'local', title: 'L', relativePath: 'L.png' }] },
      externalItemsById: {
        drive: { id: 'drive', title: 'D', source: 'gdrive', driveFileId: 'file_1' },
      },
    });
    expect(items.map((i) => i.id)).toEqual(['local', 'drive']);
  });
});

describe('Project Art drag to generation references', () => {
  it('wires tray, OpenArt, Meshy and Tripo reference stages as drop targets', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const tray = readFileSync(join(root, 'editor/projectArt/GenerationReferencesTray.jsx'), 'utf8');
    const hook = readFileSync(join(root, 'editor/projectArt/useProjectArtItemsDrop.js'), 'utf8');
    const openArt = readFileSync(join(root, 'editor/openart/controls/OpenArtReferenceField.jsx'), 'utf8');
    const openArtHook = readFileSync(join(root, 'editor/openart/controls/useOpenArtReference.js'), 'utf8');
    const meshy = readFileSync(join(root, 'editor/meshy/MeshyControls.jsx'), 'utf8');
    const tripo = readFileSync(join(root, 'editor/tripo/TripoControls.jsx'), 'utf8');
    expect(hook).toContain('resolveDroppedProjectArtItems');
    expect(tray).toContain('useProjectArtItemsDrop');
    expect(tray).toContain('addItemsAsGenerationReferences');
    expect(openArt).toContain('useProjectArtItemsDrop');
    expect(openArtHook).toContain('sendProjectArtToGeneration');
    expect(meshy).toContain('useProjectArtItemsDrop');
    expect(meshy).toContain('sendProjectArtToMeshy');
    expect(tripo).toContain('useProjectArtItemsDrop');
    expect(tripo).toContain('sendProjectArtToTripo');
    const artNav = readFileSync(join(root, 'editor/aiAssets/AiAssetsProjectArtNav.jsx'), 'utf8');
    expect(artNav).toContain('setProjectArtItemsDragData');
    expect(artNav).toContain('draggable');
    // Reference row keeps Import; Select Region / Remove live on the preview (dbl-click / RMB).
    expect(meshy).not.toMatch(/ref-actions[\s\S]*?>\s*Select Region\s*</);
    expect(meshy).not.toMatch(/ref-actions[\s\S]*?>\s*Remove\s*</);
  });
});

describe('Project Art drag to folder (move / Drive copy)', () => {
  const items = [
    { id: 'a', title: 'A', relativePath: 'Imports/a.png' },
    { id: 'b', title: 'B', relativePath: 'Props/b.png' },
    { id: 'root', title: 'Root', relativePath: 'root.png' },
    {
      id: 'drive',
      title: 'D',
      relativePath: 'd.png',
      source: 'gdrive',
      driveFileId: 'gdrive_file_1',
    },
  ];

  it('allows both copy (collections / Drive) and move (folders) on one drag', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['a']);
    expect(dt.effectAllowed).toBe('copyMove');
  });

  it('finds the folder an item lives in', () => {
    expect(artItemFolder(items[0])).toBe('Imports');
    expect(artItemFolder(items[2])).toBe('');
    expect(artItemFolder({ relativePath: 'A\\B\\c.png' })).toBe('A/B');
  });

  it('plans local moves and Drive copies into the target folder', () => {
    const plan = planArtFolderMove(['a', 'b', 'root', 'drive', 'missing'], 'Props', items);
    expect(plan.toMove.map((i) => i.id)).toEqual(['a', 'root']);
    expect(plan.toCopy.map((i) => i.id)).toEqual(['drive']);
    expect(plan.alreadyThere).toBe(1);
    expect(plan.readOnly).toBe(1);
    expect(plan.missing).toBe(1);
  });

  it('treats the empty path as the Project Art root', () => {
    const plan = planArtFolderMove(['a', 'root'], '', items);
    expect(plan.toMove.map((i) => i.id)).toEqual(['a']);
    expect(plan.alreadyThere).toBe(1);
    expect(plan.toCopy).toEqual([]);
  });

  it('wires folder tree and gallery folder tiles as drop targets', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt');
    const tree = readFileSync(join(dir, 'ProjectArtFolderTree.jsx'), 'utf8');
    const panel = readFileSync(join(dir, 'ProjectArtLibraryPanel.jsx'), 'utf8');
    const gallery = readFileSync(join(dir, 'ProjectArtGallery.jsx'), 'utf8');
    const center = readFileSync(join(dir, 'panel/ProjectArtCenter.jsx'), 'utf8');
    expect(tree).toContain('IconFolder');
    expect(tree).toContain('bb-project-art__folder-icon');
    expect(tree).toContain('bb-content-folder__count');
    expect(tree).toContain('rootCount');
    expect(tree).toContain('onItemsDrop');
    const hook = readFileSync(join(dir, 'useProjectArtFolderDrop.js'), 'utf8');
    expect(panel).toContain('useProjectArtFolderDrop');
    expect(panel).toContain('listArtItemsForFolderDrop');
    expect(hook).toContain('planArtFolderMove');
    expect(hook).toMatch(/projectArtMove\(\{ from: item\.relativePath, toDir: folderPath \}\)/);
    expect(hook).toContain('copyExternalItemToProjectArt');
    const storeSrc = readFileSync(join(dir, 'projectArtStore.js'), 'utf8');
    // Drive → Project Art must refresh tree counts, not only library.json.
    expect(storeSrc).toMatch(
      /copyExternalItemToProjectArt[\s\S]*?await loadMeta\(\)\.catch[\s\S]*?await refreshTree\(\)\.catch/,
    );
    expect(gallery).toContain('onFolderItemsDrop');
    expect(gallery).toContain('includesDrive');
    expect(center).toContain('folderDropEnabled={store.librarySource !== \'gdrive\'}');
    expect(center).toContain('onFolderItemsDrop={folderDrop.onDropOnFolder}');
  });
});

describe('Project Art gallery drop vs collection drag', () => {
  it('panel ignores internal art-item drops on the gallery import handler', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const projectArtDir = join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt');
    // The panel is split across a few files; the gallery import handler lives in ProjectArtGallery.jsx.
    const panelSource = [
      ...projectArtPanelFiles(),
      'ProjectArtGallery.jsx',
      'GenerationReferencesTray.jsx',
      'ArtPreviewDetail.jsx',
    ].map((name) => readFileSync(join(projectArtDir, name), 'utf8')).join('\n');
    expect(panelSource).toMatch(/hasProjectArtItemsDrag\(e\.dataTransfer\)\) return/);
    expect(panelSource).toContain('resolveCollectionEligibleFromItems');
  });
});
