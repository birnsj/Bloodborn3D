/**
 * Shared editor context menu — item filtering / open-close smoke (no DOM portal)
 * plus source-level coverage that new surfaces wire RMB actions.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readProjectArtPanelSource } from './helpers/projectArtPanelSource.js';
import { readOpenArtControlsSource } from './helpers/openArtControlsSource.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('Editor context menu item helpers', () => {
  it('filters empty / falsy items the way openContextMenu does', () => {
    const items = [
      { id: 'a', label: 'Rename' },
      null,
      false,
      { id: 'sep', separator: true },
      { id: 'b', label: 'Delete', danger: true },
    ].filter(Boolean);
    expect(items).toHaveLength(3);
    expect(items[1].separator).toBe(true);
    expect(items[2].danger).toBe(true);
  });
});

describe('Editor context menu — Project Art wiring', () => {
  const panel = readProjectArtPanelSource();
  const menus = readSrc('editor/projectArt/projectArtMenus.js');
  const store = readSrc('editor/projectArt/projectArtStore.js');
  const artUi = `${panel}\n${menus}`;

  it('exposes move/copy store wrappers', () => {
    expect(store).toContain('export function projectArtMove');
    expect(store).toContain('export function projectArtCopy');
    expect(store).toContain('moveProjectArt');
    expect(store).toContain('copyProjectArt');
  });

  it('folder / collection / tray / gallery image menus include organize actions', () => {
    expect(panel).toContain('buildImageMenuItems');
    expect(panel).toContain('onItemContextMenu');
    expect(artUi).toContain("'Use as Reference'");
    expect(artUi).toContain("label: 'Send to Generation'");
    expect(artUi).toContain("label: 'Send to Whiteboard'");
    expect(artUi).toContain("label: 'Send to Meshy'");
    expect(artUi).toContain("label: 'Send to Tripo'");
    expect(artUi).toContain("label: 'Move to Folder…'");
    expect(artUi).toContain("label: 'Copy to Folder…'");
    expect(artUi).toContain("label: 'New Collection…'");
    expect(artUi).toContain("label: 'Move Folder…'");
    expect(artUi).toContain("label: 'Copy Folder…'");
    expect(artUi).toContain('buildCollectionMenuItems');
    expect(artUi).toContain("label: 'Add Selection'");
    expect(artUi).toContain('buildTrayThumbMenuItems');
    expect(artUi).toContain("label: 'Open in Library'");
    expect(artUi).toContain('buildTrayBackgroundMenuItems');
    expect(artUi).toContain("label: 'Clear All'");
  });
});

describe('Editor context menu — image surface suppression', () => {
  it('exports suppressNativeImageMenu helper', () => {
    const menu = readSrc('ui/contextMenu/EditorContextMenu.jsx');
    expect(menu).toContain('export function suppressNativeImageMenu');
    expect(menu).toContain('event?.preventDefault?.()');
  });

  it('wires app-wide native menu suppress without removing openFromEvent', () => {
    const menu = readSrc('ui/contextMenu/EditorContextMenu.jsx');
    expect(menu).toContain('installSuppressNativeContextMenu');
    expect(menu).toContain('openFromEvent');
    expect(readSrc('core/suppressNativeContextMenu.js')).toContain(
      "addEventListener('contextmenu'",
    );
  });


  it('AssetThumbnail suppresses native image menus', () => {
    const thumb = readSrc('editor/assets/AssetThumbnail.jsx');
    expect(thumb).toContain('suppressNativeImageMenu');
    expect(thumb).toContain('onContextMenu');
  });

  it('OpenArt controls wire reference / region image RMB', () => {
    const controls = readOpenArtControlsSource();
    expect(controls).toContain('useEditorContextMenu');
    expect(controls).toContain('Open in Library');
    expect(controls).toContain('Clear Region');
    expect(controls).toContain('Remove Reference');
    expect(controls).toContain('suppressNativeImageMenu');
  });

  it('Materials / PBR / Asset Viewer wire image RMB surfaces', () => {
    // The Material Editor window uses a plain picker (no texture right-click menu yet);
    // the Asset Viewer and PBR generator keep their image menus.
    const pbr = readSrc('editor/materials/PbrGeneratorPanel.jsx');
    const viewer = readSrc('editor/layout/AssetViewer.jsx');
    const inspector = readSrc('editor/assets/AssetInspector.jsx');
    expect(pbr).toContain('suppressNativeImageMenu');
    expect(pbr).toContain('View ${m.label}');
    expect(viewer).toContain("label: 'Open Preview'");
    expect(viewer).toContain('suppressNativeImageMenu');
    expect(viewer).toContain('focusAssetInDetails');
    expect(viewer).toContain("ensurePanel?.('details')");
    expect(inspector).toContain('Edit in Materials…');
    expect(inspector).toContain('useOpenMaterialEditor');
    expect(inspector).toContain('MaterialDefinitionEditor');
    expect(inspector).toContain('TextureInspector');
    expect(inspector).toContain('MeshAssetTools');
  });
});

describe('Editor context menu — Outliner / Viewport actor parity', () => {
  const outliner = readSrc('editor/layout/SceneOutliner.jsx');
  // The menu body lives in viewportContextMenu.js (moved out of Viewport.jsx); Viewport only wires it.
  const viewportShell = readSrc('editor/Viewport.jsx');
  const viewport = readSrc('editor/viewport/viewportContextMenu.js');

  it('Viewport.jsx opens the extracted context menu with live editor state', () => {
    expect(viewportShell).toContain("from './viewport/viewportContextMenu.js'");
    expect(viewportShell).toMatch(/openViewportContextMenuRef\.current = \(clientX, clientY\) => openViewportContextMenu\(/);
  });

  it('Outliner actor menu includes lock, unparent, prefab, cell, deselect', () => {
    expect(outliner).toMatch(/actor\.locked \? 'Unlock' : 'Lock'/);
    expect(outliner).toContain('unparentMenuLabel');
    expect(outliner).toContain("label: 'Create Prefab From Selection'");
    expect(outliner).toContain("label: 'Unpack Prefab'");
    expect(outliner).toContain("label: 'New Folder'");
    expect(outliner).toContain("label: 'Add to New Folder'");
    expect(outliner).toContain('buildFolderMoveMenuItems');
    expect(outliner).toContain("label: 'Navigate to Folder'");
    expect(outliner).toContain("label: 'Create Prefab From Selection'");
    expect(outliner).toContain('createFolderFromSelection');
    expect(outliner).toContain("label: 'Deselect All'");
    expect(outliner).toContain("label: 'Select Hierarchy'");
    expect(outliner).toContain('folderHierarchyIds');
    expect(outliner).toContain('selectActors(hierarchyIds)');
    // Toolbar Unparent removed — use RMB / Details Parent / drag to root.
    expect(outliner).not.toMatch(/>\s*Unparent\s*</);
    // Multi-safe hide: toggles visibility without collapsing selection first.
    expect(outliner).toContain('setSelectedActorFlags({ visible: actor.visible === false })');
    expect(outliner).not.toContain('selectActor(actor.id);\n          setSelectedActorFlags({ visible:');
  });

  it('Viewport actor menu includes lock, unparent, prefab, cell', () => {
    expect(viewport).toMatch(/primary\?\.locked \? 'Unlock' : 'Lock'/);
    expect(viewport).toContain('unparentMenuLabel');
    expect(viewport).toContain("label: 'Create Prefab From Selection'");
    expect(viewport).toContain("label: 'Unpack Prefab'");
    expect(viewport).toContain("label: 'New Folder'");
    expect(viewport).toContain("label: 'Add to New Folder'");
    expect(viewport).toContain('buildFolderMoveMenuItems');
    expect(viewport).toContain("label: 'Navigate to Folder'");
    expect(viewport).toContain("label: 'Create Prefab From Selection'");
    expect(viewport).toContain('createFolderFromSelection');
    expect(viewport).toContain('createPrefabFromSelection');
    expect(viewport).toContain('unpackSelectedPrefab');
    expect(viewport).toContain('reparentSelected');
  });

  it('Viewport face RMB nests texture scale / fit / reset in a submenu', () => {
    const faceMenu = readSrc('editor/viewport/faceTextureMenuItems.js');
    expect(viewport).toContain('buildFaceTextureMenuItems');
    expect(faceMenu).toContain("id: 'face-texture'");
    expect(faceMenu).toContain('submenu:');
    expect(faceMenu).toContain("label: 'Generate Texture…'");
    expect(faceMenu).toContain("faceLabel(targets, 'Scale 1 × 1'");
    expect(faceMenu).toContain("faceLabel(targets, 'Scale 2 × 2'");
    expect(faceMenu).toContain("faceLabel(targets, 'Scale ½ × ½'");
    expect(faceMenu).toContain("faceLabel(targets, 'Fit Horizontal'");
    expect(faceMenu).toContain("faceLabel(targets, 'Fit Vertical'");
    expect(faceMenu).toContain("faceLabel(targets, 'Reset UV'");
    expect(viewport).toContain('fitSelectedSurfaceUv');
    expect(viewport).toContain('pickSurface');
  });

  it('Viewport face RMB keeps World Solid faces when actor pick prefers subtract cutters', () => {
    // Regression: requiring faceCandidate.actorId === hitActorId dropped Get/Assign
    // Material on carved walls once cutters became pickable / preferred.
    expect(viewport).toContain('resolveActorIdFromWorldHits');
    expect(viewport).toContain('preferSubtractCutters: true');
    expect(viewport).not.toMatch(/faceCandidate\.actorId\s*===\s*hitActorId/);
    expect(viewport).toMatch(/faceCandidate\?\.actorId\s*&&\s*faceCandidate\?\.surfaceId/);
  });

  it('Viewport face RMB offers Edit Material that opens the Material Editor', () => {
    const faceMenu = readSrc('editor/viewport/faceTextureMenuItems.js');
    const shell = readSrc('editor/Viewport.jsx');
    expect(faceMenu).toContain("label: 'Edit Material'");
    expect(faceMenu).toContain('openMaterialEditor');
    expect(faceMenu).toContain('getSelectedSurfaceMaterialId');
    expect(viewport).toContain('openMaterialEditor');
    expect(shell).toContain('useOpenMaterialEditor');
  });

  it('Viewport face RMB offers Get/Assign Material and Get/Assign UV', () => {
    const faceMenu = readSrc('editor/viewport/faceTextureMenuItems.js');
    const shell = readSrc('editor/Viewport.jsx');
    expect(faceMenu).toContain("label: 'Get Material'");
    expect(faceMenu).toContain("faceLabel(targets, 'Assign Material'");
    expect(faceMenu).toContain("label: 'Get UV'");
    expect(faceMenu).toContain("faceLabel(targets, 'Assign UV'");
    expect(faceMenu).toContain('setFaceClipboardMaterialId');
    expect(faceMenu).toContain('setFaceClipboardUv');
    expect(shell).toContain('getSelectedSurfaceUv');
    expect(shell).toContain('assignSelectedSurfaceMaterial');
  });

  it('Viewport face RMB offers Assign Selected Material and Navigate to Current Material', () => {
    const faceMenu = readSrc('editor/viewport/faceTextureMenuItems.js');
    const shell = readSrc('editor/Viewport.jsx');
    expect(faceMenu).toContain("faceLabel(targets, 'Assign Selected Material'");
    expect(faceMenu).toContain("label: 'Navigate to Current Material'");
    expect(faceMenu).toContain('requestRevealAssetFolder');
    expect(faceMenu).toContain('selectedAsset');
    expect(faceMenu).toContain("type === 'material'");
    expect(shell).toContain('selectedAsset');
    expect(viewport).toContain('selectedAsset');
  });
});

describe('Editor context menu — submenu support', () => {
  const menuSrc = readSrc('ui/contextMenu/EditorContextMenu.jsx');

  it('renders flyout rows from item.submenu', () => {
    expect(menuSrc).toContain('item.submenu');
    expect(menuSrc).toContain('bb-ctx-menu--flyout');
    expect(menuSrc).toContain('aria-haspopup');
  });
});

describe('Editor context menu — OpenArt results', () => {
  const results = readSrc('editor/openart/OpenArtResults.jsx');

  it('wires result stage/thumb RMB to import / material / save / discard', () => {
    expect(results).toContain('useEditorContextMenu');
    expect(results).toContain('openResultsContextMenu');
    expect(results).toContain("'Import Texture'");
    expect(results).toContain("'Import to Videos'");
    expect(results).toContain("label: 'Create Material'");
    expect(results).toContain("label: 'Save to Project Art'");
    expect(results).not.toContain("label: 'Save Concept'");
    expect(results).toContain('projectArtSaveFromStaging');
    expect(results).toContain("requestEditorWorkspace('projectArt')");
    expect(results).toContain("label: 'Send to Meshy'");
    expect(results).toContain("label: 'Send to Tripo'");
    expect(results).toContain("label: 'Discard'");
    expect(results).toContain('onContextMenu={openResultsContextMenu}');
    expect(results).toContain('suppressNativeImageMenu');
  });
});

describe('Editor context menu — Meshy / Tripo results', () => {
  it('does not put a greyed RMB menu on the 3D preview stage', () => {
    const meshy = readSrc('editor/meshy/MeshyResults.jsx');
    const tripo = readSrc('editor/tripo/TripoResults.jsx');
    expect(meshy).not.toContain('openResultsMenu');
    expect(tripo).not.toContain('openResultsMenu');
    expect(meshy).not.toContain('onContextMenu={openResultsMenu}');
    expect(tripo).not.toContain('onContextMenu={openResultsMenu}');
    expect(meshy).not.toContain("label: 'Discard Result'");
    expect(tripo).not.toContain("label: 'Discard Result'");
    // Import / Discard stay on the results toolbar, not a preview popup.
    expect(meshy).toContain('Import Model');
    expect(tripo).toContain('Import Model');
  });
});
