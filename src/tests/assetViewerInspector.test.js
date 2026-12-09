import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

describe('Asset selection → Details panel', () => {
  const viewer = read('editor/layout/AssetViewer.jsx');
  const details = read('editor/layout/DetailsPanel.jsx');
  const section = read('editor/details/AssetDetailsSection.jsx');
  const inspector = read('editor/assets/AssetInspector.jsx');

  it('routes Asset Viewer clicks into the Details panel (no side inspector pane)', () => {
    expect(viewer).toContain('focusAssetInDetails');
    expect(viewer).toContain("ensurePanel?.('details')");
    expect(viewer).toContain('deselectAllActors');
    expect(viewer).toContain('bb-asset-viewer__body--list-only');
    expect(viewer).not.toContain('data-asset-inspector-pane');
  });

  it('Details panel hosts AssetDetailsSection for the selected asset', () => {
    expect(details).toContain('AssetDetailsSection');
    expect(details).toContain('selectedAsset');
    expect(section).toContain('AssetInspector');
    expect(section).not.toContain('TextureEditor');
    expect(section).toContain('data-asset-details');
  });

  it('Texture Editor opens as a floating tool window (dockable)', () => {
    expect(viewer).toContain('openTextureEditorPanel');
    expect(viewer).toContain("asset?.type === 'texture'");
    expect(viewer).not.toContain('bb-dialog--texture-editor');
    const dock = read('editor/layout/dockLayout.js');
    expect(dock).toContain("id: 'textureEditor'");
    expect(dock).toContain('openTextureEditorPanel');
    expect(dock).toContain('openFloatingAssetEditorPanel');
    expect(dock).toContain('assetEditorFloatSize');
    const panels = (read('editor/layout/dockPanels.jsx') + read('editor/layout/dockviewComponents.js'));
    expect(panels).toContain('TextureEditorDockPanel');
    expect(panels).toContain('textureEditor:');
    const editor = read('editor/assets/TextureEditor.jsx');
    expect(editor).toContain('bb-texture-editor__viewport');
    expect(editor).toContain('bb-texture-editor__sidebar');
    expect(editor).toContain('TexturePreviewCanvas');
    expect(editor).toContain('TextureInspector');
    expect(editor).toContain('column');
    expect(editor).toContain('CollapsibleGroup');
    expect(editor).toContain('mode="collapse"');
    expect(editor).toContain('textureEditor.identity');
    expect(editor).toContain('navigable');
    expect(editor).toContain('showUnitGrid');
    expect(editor).toContain('Reset view');
    expect(editor).not.toContain('Inspect full map');
    expect(editor).not.toContain('title="Texture"');
    const grid = read('editor/assets/texturePreviewUnitGrid.js');
    expect(grid).toContain('TEXTURE_TILE_EDITOR_UNITS');
    expect(grid).toContain('createTextureUnitGrid');
    expect(grid).toContain('orthoHalfExtents');
    const preview = read('editor/assets/TexturePreviewCanvas.jsx');
    expect(preview).toContain('orthoHalfExtents');
    expect(preview).toContain('viewAspect');
  });

  it('Material Editor opens as a floating tool window, like the Texture Editor', () => {
    expect(viewer).toContain('openMaterialEditorPanel');
    expect(viewer).toContain("asset?.type === 'material'");
    const dock = read('editor/layout/dockLayout.js');
    expect(dock).toContain("id: 'materialEditor'");
    expect(dock).toContain('openMaterialEditorPanel');
    expect(dock).toContain('openFloatingAssetEditorPanel');
    const panels = (read('editor/layout/dockPanels.jsx') + read('editor/layout/dockviewComponents.js'));
    expect(panels).toContain('MaterialEditorDockPanel');
    expect(panels).toContain('materialEditor:');
    const editor = read('editor/materials/MaterialEditor.jsx');
    expect(editor).toContain('bb-material-editor__viewport');
    expect(editor).toContain('bb-material-editor__sidebar');
    expect(editor).toContain('MaterialDefinitionForm');
    expect(editor).toContain('MaterialPreviewStage');
  });

  it('exposes type-specific configuration editors', () => {
    expect(inspector).toContain('TextureInspector');
    expect(inspector).toContain('MeshAssetTools');
    expect(inspector).toContain('MaterialDefinitionEditor');
    expect(inspector).toContain('data-asset-inspector-fields');
  });

  it('organizes asset Details into vertical Collapsible categories', () => {
    expect(inspector).toContain('bb-asset-inspector--categories');
    expect(inspector).toContain('title="Identity"');
    expect(inspector).toContain('title="Preview"');
    expect(inspector).toContain("storageKey=\"details.asset.identity\"");
    expect(inspector).toContain('categorized');
    const meshTools = read('editor/assets/MeshAssetTools.jsx');
    expect(meshTools).toContain('title="Mesh Inspection"');
    expect(meshTools).toContain('title="Placement Pivot"');
    expect(meshTools).toContain('bb-mesh-tools--categorized');
  });

  it('documents Details-panel asset behaviour in hover help', () => {
    expect(getHelpEntry('details.asset')?.title).toBe('Asset Details');
    expect(getHelpEntry('content.asset')?.body?.toLowerCase()).toContain('details panel');
  });
});
