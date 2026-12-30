import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconFolder, IconGrid, IconList } from '../../ui/icons.jsx';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { TypeFilterMenu } from '../../ui/TypeFilterMenu.jsx';
import { defaultEnabledTypeIds } from '../../ui/typeFilterIds.js';
import {
  ASSET_TYPE_FILTERS,
  assetMatchesTypeFilter,
} from '../../assets/assetTypeFilter.js';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { AssetInspector } from '../assets/AssetInspector.jsx';
import { assetTileTypeLabel } from '../assets/assetTileTypeLabel.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useAssetReferences } from '../assets/useAssetReferences.js';
import { setTextureEditorAssetId } from '../assets/textureEditorSession.js';
import { setMaterialEditorAssetId } from '../materials/materialEditorSession.js';
import { setPrefabEditorAssetId } from '../prefabs/prefabEditorSession.js';
import { setParticleEditorAssetId } from '../particles/particleEditorSession.js';
import { useOpenSkyboxEditor } from '../skybox/useOpenSkyboxEditor.js';
import { useOpenLensflareEditor } from '../lensflare/useOpenLensflareEditor.js';
import { useLayout } from './LayoutContext.jsx';
import {
  openMaterialEditorPanel,
  openPrefabEditorPanel,
  openParticleEditorPanel,
  openTextureEditorPanel,
} from './dockLayout.js';
import { viewScaleFactor } from './viewScale.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isLevelAsset, useLevelAssetActions } from '../assets/useLevelAssetActions.js';
import { assetKindSupportsDisplayRename } from '../../assets/renameAsset.js';
import { assetKindSupportsDuplicate } from '../../assets/duplicateAsset.js';
import { isSupportedMeshImportName } from '../../assets/meshFormatIO.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  getFolderIconColor,
  importFolderForKind,
  isContentCategory,
} from '../../assets/contentFolders.js';
import { listChildFolders } from '../assets/assetViewerFolders.js';
import { videoAssetMenuItems } from '../assets/videoAssetActions.js';
import { editImage, imageAssetMenuItems, imageSourceFromAsset } from '../imageEdit/imageEditLaunch.js';
import { assetEditorFor } from '../assets/assetOpen.js';
import { openSkeletalMeshInAvatars } from '../characters/openSkeletalMeshInAvatars.js';
import { openAssetInVideoEditor } from '../videoEditor/videoEditorLaunch.js';
import { openAssetInCanvas } from '../canvas/canvasLaunch.js';
import { useOpenCanvas } from '../canvas/useOpenCanvas.js';
import { useOpenDockableEditor } from './useOpenDockableEditor.js';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import { CONTENT_FOLDER_DRAG } from '../assets/assetFolderDrop.js';
import {
  NAVIGATE_TO_ASSET_FOLDER_LABEL,
  OPEN_IN_EXPLORER_LABEL,
  requestRevealAssetFolder,
  requestRevealAssetInExplorer,
} from '../assets/revealAssetFolder.js';
import { useDraggableDialog } from '../../ui/dialogs/useDraggableDialog.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';

/**
 * Bottom Asset Viewer — lists assets from the Content Browser folder.
 * Single click selects / highlights for Details and assigning. Double-click opens the asset in its
 * editor (see assetOpen.js): pictures → Edit Image, videos and timelines → Video Editor, levels
 * open, skyboxes → Skybox Editor, lensflares → Lensflare Editor, materials → Material Editor, skeletal meshes → Avatars, the rest → the preview window.
 * Shift / Ctrl / Alt+click multi-select.
 */
export function AssetViewer({ docked = false } = {}) {
  const {
    layout, patch, ensurePanel, dockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;
  const {
    selectedAssetId,
    selectedAssetIds,
    selectedAsset,
    selectAsset,
    selectAssetInList,
    retainSelection,
    searchQuery,
    setSearchQuery,
    queryAssets,
    beginAssetDrag,
    importTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    createNewMaterial,
    createNewController,
    dragMime,
    notify,
    folders,
    registry,
    mutateFolders,
    renameAssetDisplayName,
    duplicateAssetById,
    createMaterialInstanceOf,
  } = useAssetBrowser();
  const {
    createPrefabFromSelection,
    selectedActorIds,
    deselectAllActors,
    mode,
    notify: notifyEditor,
  } = useEditor();
  const { prompt } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const levelActions = useLevelAssetActions();
  const { referencesMenuItem } = useAssetReferences();
  const { sendTexture } = useSendToWhiteboard();

  const folder = layout.contentFolder || 'Project Content/Materials';
  const viewMode = layout.contentViewMode || 'grid';
  const thumbSize = layout.contentThumbSize || 56;
  const listThumbSize = Math.max(24, Math.round(thumbSize * 0.55));
  const [dropHover, setDropHover] = useState(false);
  const [previewSession, setPreviewSession] = useState(null); // { asset, folder }
  const [typeFilterIds, setTypeFilterIds] = useState(() => defaultEnabledTypeIds(ASSET_TYPE_FILTERS));
  const textureInputRef = useRef(null);
  const meshInputRef = useRef(null);

  const assets = useMemo(
    () => queryAssets(folder).filter((asset) => assetMatchesTypeFilter(asset, typeFilterIds)),
    [queryAssets, folder, typeFilterIds],
  );
  const onTypeFilterChange = (next) => {
    setTypeFilterIds(next);
    const hidden = new Set(
      queryAssets(folder).filter((a) => !assetMatchesTypeFilter(a, next)).map((a) => a.id),
    );
    retainSelection((id) => !hidden.has(id));
  };
  const assetIds = useMemo(() => assets.map((a) => a.id), [assets]);
  // Direct sub-folders of the open folder show as tiles ahead of the assets.
  const registryAssets = registry?.assets;
  const registryFolderMeta = registry?.folderMeta;
  const subfolders = useMemo(
    () => listChildFolders(folders, folder, registryFolderMeta, registryAssets, searchQuery),
    [folders, folder, registryFolderMeta, registryAssets, searchQuery],
  );
  const [pickedSubfolder, setPickedSubfolder] = useState(null);
  const openSubfolder = (path) => {
    setPickedSubfolder(null);
    patch({ contentFolder: path });
  };
  const selectedAssetIdSet = useMemo(
    () => new Set(selectedAssetIds || []),
    [selectedAssetIds],
  );
  const multiCount = selectedAssetIds?.length || 0;
  // Dialog closes when the Content Browser folder changes (no effect needed).
  const previewAsset = previewSession?.folder === folder ? previewSession.asset : null;
  const previewAssetId = previewAsset?.id || null;
  // Live catalog entry for the open preview (registry refresh / meta edits).
  const livePreviewAsset = previewAssetId
    ? (selectedAsset?.id === previewAssetId ? selectedAsset : previewAsset)
    : null;

  const focusAssetInDetails = (assetId, event = null) => {
    deselectAllActors?.();
    if (event) selectAssetInList(assetId, assetIds, event);
    else selectAsset(assetId);
    ensurePanel?.('details');
  };

  const onFilesDropped = async (fileList) => {
    const files = [...fileList];
    for (const file of files) {
      const lower = file.name.toLowerCase();
      try {
        if (/\.(png|jpe?g|webp|gif|ktx2)$/i.test(lower)) {
          const target = importFolderForKind(folder, 'Textures');
          const asset = await importTexture(file, target ? { folder: target } : {});
          patch({ contentFolder: asset?.folder || target || 'Textures' });
        } else if (isSupportedMeshImportName(file.name)) {
          const target = importFolderForKind(folder, 'Meshes');
          const asset = await importMesh(file, target ? { folder: target } : {});
          patch({ contentFolder: asset?.folder || target || 'Meshes' });
        } else {
          notify(`Unsupported file: ${file.name}`);
        }
      } catch (err) {
        notify(err.message);
      }
    }
  };

  const onDragOver = (e) => {
    const types = [...e.dataTransfer.types];
    if (types.includes('Files') || types.includes(dragMime) || types.includes('text/plain')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setDropHover(true);
    }
  };

  const openCanvasWindow = useOpenCanvas();
  const openSkyboxEditor = useOpenSkyboxEditor();
  const openLensflareEditor = useOpenLensflareEditor();
  const openVideoEditor = useOpenDockableEditor('video');
  const openCharactersEditor = useOpenDockableEditor('characters');
  const openInVideoEditor = (asset) => openAssetInVideoEditor(asset, { registry, setWorkspace, openVideoEditor });
  const openInCanvas = (asset) => openAssetInCanvas(asset, { openCanvasWindow });

  const openPreview = (asset) => {
    focusAssetInDetails(asset.id);
    if (assetEditorFor(asset) === 'characters') {
      void openSkeletalMeshInAvatars(asset, { openCharactersEditor, notify });
      return;
    }
    // A saved timeline opens in the Video Editor.
    if (asset?.type === 'timeline') {
      void openInVideoEditor(asset);
      return;
    }
    // A saved work board opens in the Canvas dock window (Level dock).
    if (asset?.type === 'canvas') {
      void openInCanvas(asset);
      return;
    }
    // A level has no preview dialog: double-click opens it (asks before discarding edits).
    if (isLevelAsset(asset)) {
      void levelActions.open(asset);
      return;
    }
    // A skybox opens in the Skybox Editor float (same path as Particles / Materials).
    if (asset?.type === 'skybox') {
      openSkyboxEditor(asset.id);
      return;
    }
    // A lensflare opens in the Lensflare Editor float (same path as Skybox / Materials).
    if (asset?.type === 'lensflare') {
      openLensflareEditor(asset.id);
      return;
    }
    // A dirty editor asks before changing asset (`changed` is then a promise), so the window
    // is only captioned with the new asset when the change happened at once.
    if (asset?.type === 'texture') {
      const changed = setTextureEditorAssetId(asset.id);
      const api = dockApiRef?.current;
      if (api) {
        openTextureEditorPanel(api, changed === true ? asset : null, {
          scale: viewScaleFactor(layout.uiScale),
          openAlreadyTabbed,
        });
        persistDockLayout?.();
      }
      return;
    }
    if (asset?.type === 'prefab') {
      const changed = setPrefabEditorAssetId(asset.id);
      const api = dockApiRef?.current;
      if (api) {
        openPrefabEditorPanel(api, changed === true ? asset : null, {
          scale: viewScaleFactor(layout.uiScale),
          openAlreadyTabbed,
        });
        persistDockLayout?.();
      }
      return;
    }
    if (asset?.type === 'material') {
      const changed = setMaterialEditorAssetId(asset.id);
      const api = dockApiRef?.current;
      if (api) {
        openMaterialEditorPanel(api, changed === true ? asset : null, {
          scale: viewScaleFactor(layout.uiScale),
          openAlreadyTabbed,
        });
        persistDockLayout?.();
      }
      return;
    }
    if (asset?.type === 'particle') {
      const changed = setParticleEditorAssetId(asset.id);
      const api = dockApiRef?.current;
      if (api) {
        openParticleEditorPanel(api, changed === true ? asset : null, {
          scale: viewScaleFactor(layout.uiScale),
          openAlreadyTabbed,
        });
        persistDockLayout?.();
      }
      return;
    }
    setPreviewSession({ asset, folder });
  };

  const openInEditor = (asset) => {
    const editor = assetEditorFor(asset);
    if (editor === 'image') {
      focusAssetInDetails(asset.id);
      editImage(imageSourceFromAsset(asset));
    } else if (editor === 'video') {
      focusAssetInDetails(asset.id);
      void openInVideoEditor(asset);
    } else {
      openPreview(asset);
    }
  };

  const onAssetClick = (asset, event) => {
    focusAssetInDetails(asset.id, event);
  };

  const onAssetDoubleClick = (asset) => {
    openInEditor(asset);
  };

  const closePreview = () => setPreviewSession(null);

  const inspectorProps = {
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    notify,
  };

  return (
    <section
      className={`bb-panel-chrome bb-asset-viewer${docked ? ' bb-panel-chrome--docked' : ''}`}
      data-selected-asset={selectedAssetId || ''}
      data-folder={folder}
      onDragOver={onDragOver}
      onDragLeave={() => setDropHover(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDropHover(false);
        if (e.dataTransfer.files?.length) {
          await onFilesDropped(e.dataTransfer.files);
        }
      }}
    >
      {!docked && (
        <div className="bb-panel-chrome__head">
          <span className="bb-panel-chrome__title">Asset Viewer</span>
        </div>
      )}

      <div className="bb-asset-viewer__chrome">
        <div className="bb-asset-viewer__actions">
          <button
            type="button"
            className="bb-btn"
            onClick={() => textureInputRef.current?.click()}
            {...helpProps('content.importTexture')}
          >
            Import Texture
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={() => meshInputRef.current?.click()}
            {...helpProps('content.importMesh')}
          >
            Import Mesh
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={async () => {
              try {
                const fromTex = selectedAsset?.type === 'texture' ? selectedAsset : null;
                await createNewMaterial({
                  name: fromTex ? `${fromTex.name} Material` : 'New Material',
                  baseColorMapId: fromTex?.id || null,
                  baseColor: '#ffffff',
                });
                patch({ contentFolder: 'Materials' });
              } catch (err) {
                notify(err.message);
              }
            }}
            {...helpProps('content.newMaterial')}
          >
            New Material
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={mode === 'play' || selectedActorIds.length === 0}
            title="Create prefab from selected actors / cell"
            onClick={async () => {
              try {
                const name = await prompt('Prefab name', {
                  title: 'Create Prefab',
                  initialValue: 'Cell Prefab',
                });
                if (!name?.trim()) return;
                const result = await createPrefabFromSelection(name.trim());
                if (result) patch({ contentFolder: result.asset?.folder || 'Project Content/Prefabs' });
              } catch (err) {
                notifyEditor(err.message);
              }
            }}
            {...helpProps(
              'content.createPrefab',
              mode === 'play'
                ? 'Unavailable during Play mode.'
                : (selectedActorIds.length === 0 ? 'Select actors or a cell first.' : null),
            )}
          >
            Create Prefab
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={async () => {
              try {
                const name = await prompt('Controller name', {
                  title: 'New Controller',
                  initialValue: 'New Controller',
                });
                if (!name?.trim()) return;
                await createNewController({ name: name.trim() });
                patch({ contentFolder: 'Engine Content/Controllers' });
              } catch (err) {
                notify(err.message);
              }
            }}
            {...helpProps('content.newController')}
          >
            New Controller
          </button>
        </div>
        <div className="bb-asset-viewer__folder">
          <IconFolder />
          <strong title={folder}>{folder}</strong>
          <span className="bb-muted">{assets.length}</span>
          {subfolders.length > 0 && (
            <span className="bb-muted">
              · {subfolders.length} folder{subfolders.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
        <PanelSearch
          className="bb-asset-viewer__search"
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search this folder"
          ariaLabel={`Search ${folder}`}
          helpId="content.search"
        />
        <TypeFilterMenu
          options={ASSET_TYPE_FILTERS}
          enabledIds={typeFilterIds}
          onChange={onTypeFilterChange}
          helpId="content.typeFilter"
        />
        <div className="bb-seg">
          <button
            type="button"
            className={`bb-btn bb-btn--icon${viewMode === 'grid' ? ' bb-btn--active' : ''}`}
            title="Grid view"
            onClick={() => patch({ contentViewMode: 'grid' })}
            {...helpProps('content.gridView')}
          >
            <IconGrid />
          </button>
          <button
            type="button"
            className={`bb-btn bb-btn--icon${viewMode === 'list' ? ' bb-btn--active' : ''}`}
            title="List view"
            onClick={() => patch({ contentViewMode: 'list' })}
            {...helpProps('content.listView')}
          >
            <IconList />
          </button>
        </div>
        <label
          className="bb-asset-viewer__thumb-size"
          title="Thumbnail size"
          onPointerDown={(e) => e.stopPropagation()}
          {...helpProps('assetViewer.thumbSize')}
        >
          <span className="bb-muted">Size</span>
          <input
            type="range"
            className="bb-asset-viewer__thumb-slider"
            min={32}
            max={128}
            step={4}
            value={thumbSize}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
            onChange={(e) => patch({ contentThumbSize: Number(e.target.value) })}
            aria-label="Thumbnail size"
          />
          <span className="bb-asset-viewer__thumb-value">{thumbSize}</span>
        </label>
        <input
          ref={textureInputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.gif,.hdr,.exr"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const target = importFolderForKind(folder, 'Textures');
              const asset = await importTexture(file, target ? { folder: target } : {});
              patch({ contentFolder: asset?.folder || target || 'Textures' });
            } catch (err) {
              notify(err.message);
            }
          }}
        />
        <input
          ref={meshInputRef}
          type="file"
          accept=".glb,.gltf,.fbx,.obj,.stl,.ply,.dae,.usdz"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const target = importFolderForKind(folder, 'Meshes');
              const asset = await importMesh(file, target ? { folder: target } : {});
              patch({ contentFolder: asset?.folder || target || 'Meshes' });
            } catch (err) {
              notify(err.message);
            }
          }}
        />
      </div>

      <div
        className={`bb-asset-viewer__body bb-asset-viewer__body--list-only${dropHover ? ' is-drop-target' : ''}`}
        style={{
          ['--bb-asset-thumb-size']: `${thumbSize}px`,
          ['--bb-asset-tile-size']: `${thumbSize + 40}px`,
          ['--bb-asset-list-thumb-size']: `${listThumbSize}px`,
        }}
      >
        {assets.length === 0 && subfolders.length === 0 ? (
          <div className="bb-content-empty">
            <IconFolder />
            <span>
              {searchQuery.trim()
                ? 'No assets match this search.'
                : queryAssets(folder).length
                  ? 'No assets match the type filter.'
                  : `${folder} is empty. Import textures/meshes or create a material.`}
            </span>
          </div>
        ) : (
          <ul className={`bb-asset-list bb-asset-list--${viewMode}`}>
            {subfolders.map((sub) => {
              const size = viewMode === 'grid' ? thumbSize : listThumbSize;
              const iconColor = getFolderIconColor(sub.path, registryFolderMeta);
              return (
                <li key={`folder:${sub.path}`}>
                  <button
                    type="button"
                    className={`bb-asset-tile bb-asset-tile--folder${pickedSubfolder === sub.path ? ' is-selected' : ''}`}
                    data-folder-path={sub.path}
                    draggable
                    onDragStart={(e) => {
                      // Same payload as a Content Browser folder row, so every folder drop target
                      // (including the Move Folder confirmation) works for tiles too. No
                      // text/plain: the viewport reads that as an asset id.
                      e.dataTransfer.setData(CONTENT_FOLDER_DRAG, sub.path);
                      e.dataTransfer.effectAllowed = 'move';
                      setPickedSubfolder(sub.path);
                    }}
                    onClick={() => setPickedSubfolder(sub.path)}
                    onDoubleClick={() => openSubfolder(sub.path)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') openSubfolder(sub.path);
                    }}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setPickedSubfolder(sub.path);
                      openFromEvent(event, [
                        {
                          id: 'open-folder',
                          label: 'Open Folder',
                          onSelect: () => openSubfolder(sub.path),
                        },
                      ]);
                    }}
                    title={`${sub.name} (folder, ${sub.count} item${sub.count === 1 ? '' : 's'}) — double-click or Enter to open, drag onto a Content Browser folder to move it`}
                  >
                    <span
                      className="bb-asset-thumb bb-asset-thumb--folder"
                      style={{
                        width: size,
                        height: size,
                        ...(iconColor ? { color: iconColor } : null),
                      }}
                      aria-hidden
                    >
                      <IconFolder width={Math.max(14, Math.round(size * 0.7))} height={Math.max(14, Math.round(size * 0.7))} />
                    </span>
                    <span className="bb-asset-tile__name">{sub.name}</span>
                    <span className="bb-asset-tile__type">{sub.count} item{sub.count === 1 ? '' : 's'}</span>
                  </button>
                </li>
              );
            })}
            {assets.map((asset) => {
              const selected = selectedAssetIdSet.has(asset.id);
              const size = viewMode === 'grid' ? thumbSize : listThumbSize;
              return (
                <li key={asset.id}>
                  <button
                    type="button"
                    className={`bb-asset-tile${selected ? ' is-selected' : ''}`}
                    data-asset-id={asset.id}
                    draggable
                    onDragStart={(e) => beginAssetDrag(e, asset)}
                    onClick={(e) => onAssetClick(asset, e)}
                    onDoubleClick={() => onAssetDoubleClick(asset)}
                    onContextMenu={(event) => {
                      suppressNativeImageMenu(event);
                      if (!selected) focusAssetInDetails(asset.id);
                      const moveIds = selected && selectedAssetIds.length > 1
                        ? selectedAssetIds
                        : [asset.id];
                      const moveTargets = (folders || []).filter((f) => (
                        f !== asset.folder
                        && !isContentCategory(f, registry?.folderMeta)
                      ));
                      if (isLevelAsset(asset)) {
                        openFromEvent(event, [
                          ...levelActions.menuItems(asset),
                          { id: 'select', label: 'Select', onSelect: () => focusAssetInDetails(asset.id) },
                          referencesMenuItem(asset.id),
                          {
                            id: 'navigate-folder',
                            label: NAVIGATE_TO_ASSET_FOLDER_LABEL,
                            onSelect: () => requestRevealAssetFolder(asset.id),
                          },
                          {
                            id: 'open-in-explorer',
                            label: OPEN_IN_EXPLORER_LABEL,
                            onSelect: () => requestRevealAssetInExplorer(asset.id),
                          },
                        ]);
                        return;
                      }
                      openFromEvent(event, [
                        {
                          id: 'preview',
                          label: 'Open Preview',
                          onSelect: () => openPreview(asset),
                        },
                        ...videoAssetMenuItems(asset, { notify, openInEditor: openInVideoEditor }),
                        ...imageAssetMenuItems(asset, {
                          onSendToWhiteboard: sendTexture,
                        }),
                        {
                          id: 'select',
                          label: 'Select',
                          onSelect: () => focusAssetInDetails(asset.id),
                        },
                        {
                          id: 'rename',
                          label: 'Rename…',
                          disabled: !assetKindSupportsDisplayRename(asset.kind || asset.type)
                            || !renameAssetDisplayName,
                          onSelect: async () => {
                            const next = await prompt('New name:', {
                              title: 'Rename Asset',
                              initialValue: asset.name || '',
                            });
                            if (next == null) return;
                            try {
                              const renamed = await renameAssetDisplayName(asset.id, next);
                              notify?.(
                                renamed?.name === asset.name
                                  ? `Kept name “${asset.name}”`
                                  : `Renamed to ${renamed?.name || next}`,
                                { dialog: false },
                              );
                            } catch (err) {
                              notify?.(err.message || 'Could not rename asset', { dialog: true });
                            }
                          },
                        },
                        {
                          id: 'duplicate',
                          label: 'Duplicate',
                          disabled: !assetKindSupportsDuplicate(asset.kind || asset.type)
                            || !duplicateAssetById,
                          onSelect: async () => {
                            try {
                              await duplicateAssetById(asset.id);
                            } catch (err) {
                              notify?.(err.message || 'Could not duplicate asset', { dialog: true });
                            }
                          },
                        },
                        referencesMenuItem(asset.id),
                        ...((asset.kind || asset.type) === 'material' && !asset.meta?.parentId && createMaterialInstanceOf
                          ? [{
                            id: 'create-material-instance',
                            label: 'Create Material Instance',
                            onSelect: async () => {
                              try {
                                await createMaterialInstanceOf(asset.id);
                              } catch (err) {
                                notify?.(err.message || 'Could not create instance', { dialog: true });
                              }
                            },
                          }]
                          : []),
                        {
                          id: 'navigate-folder',
                          label: NAVIGATE_TO_ASSET_FOLDER_LABEL,
                          onSelect: () => requestRevealAssetFolder(asset.id),
                        },
                        {
                          id: 'open-in-explorer',
                          label: OPEN_IN_EXPLORER_LABEL,
                          onSelect: () => requestRevealAssetInExplorer(asset.id),
                        },
                        {
                          id: 'move-to',
                          label: moveIds.length > 1
                            ? `Move ${moveIds.length} To Folder`
                            : 'Move To Folder',
                          disabled: !moveTargets.length || !mutateFolders,
                          submenu: moveTargets.map((target) => ({
                            id: `move-${target}`,
                            label: target,
                            onSelect: async () => {
                              try {
                                for (const assetId of moveIds) {
                                  await mutateFolders({
                                    type: 'move-asset',
                                    assetId,
                                    folder: target,
                                  });
                                }
                                notify?.(
                                  moveIds.length > 1
                                    ? `Moved ${moveIds.length} assets to ${target}`
                                    : `Moved ${asset.name} to ${target}`,
                                  { dialog: false },
                                );
                              } catch (err) {
                                notify?.(err.message || 'Could not move asset', { dialog: true });
                              }
                            },
                          })),
                        },
                      ]);
                    }}
                    title={`${asset.name} (${assetTileTypeLabel(asset)}) — click to open in its editor; Shift range, Ctrl toggle, Alt remove to select (Details panel)`}
                    {...tutorialProps('content.asset')}
                  >
                    <AssetThumbnail asset={asset} size={size} />
                    <span className="bb-asset-tile__name">{asset.name}</span>
                    <span className="bb-asset-tile__type">{assetTileTypeLabel(asset)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {livePreviewAsset ? (
        <AssetPreviewDialog
          key={livePreviewAsset.id}
          asset={livePreviewAsset}
          onClose={closePreview}
          multiCount={multiCount}
          {...inspectorProps}
        />
      ) : null}
    </section>
  );
}

function AssetPreviewDialog({
  asset,
  onClose,
  importDerivedMeshGlb,
  updateMeshMeta,
  updateTextureMeta,
  notify,
  multiCount = 1,
}) {
  const isMaterial = asset?.type === 'material';
  const canShow = Boolean(asset) && asset.type !== 'texture';
  const { dialogRef, headerDragProps } = useDraggableDialog(canShow);

  if (typeof document === 'undefined') return null;
  // Textures use the Texture Editor dock panel instead of this dialog.
  if (!canShow) return null;

  return createPortal(
    <div className="bb-dialog-root" role="presentation">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Close asset preview"
        onClick={() => onClose?.()}
      />
      <div
        ref={dialogRef}
        className={`bb-dialog bb-dialog--asset-preview${isMaterial ? ' bb-dialog--asset-preview-material' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-asset-preview-title"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <div className="bb-asset-preview__header-text">
            <h2 id="bb-asset-preview-title" className="bb-dialog__title">
              {asset.name}
            </h2>
            <p className="bb-muted bb-asset-preview__header-sub">
              {assetTileTypeLabel(asset)} · {asset.folder}
            </p>
          </div>
          <WindowCloseButton
            onClick={() => onClose?.()}
            {...helpProps('assetViewer.clear')}
          />
        </div>
        <div className="bb-dialog__body bb-asset-preview-dialog">
          <AssetInspector
            asset={asset}
            mode="dialog"
            multiCount={multiCount}
            importDerivedMeshGlb={importDerivedMeshGlb}
            updateMeshMeta={updateMeshMeta}
            updateTextureMeta={updateTextureMeta}
            notify={notify}
            onClose={onClose}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
