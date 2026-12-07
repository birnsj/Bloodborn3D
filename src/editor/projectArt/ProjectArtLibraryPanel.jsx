import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  LIBRARY_THUMB_SIZE_DEFAULT,
  LIBRARY_THUMB_SIZE_MAX,
  LIBRARY_THUMB_SIZE_MIN,
  clearGenerationReferencesWarning,
  getAiAssetsUiState,
  setLibraryThumbSize,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
  sendProjectArtToMeshy,
} from './generationHandoff.js';
import { FolderTree } from './ProjectArtFolderTree.jsx';
import {
  filterCollectionEligibleIds,
  hasProjectArtItemsDrag,
  readProjectArtItemIds,
} from './projectArtDrag.js';
import { useProjectArtFolderDrop } from './useProjectArtFolderDrop.js';
import { openProjectArtFloat } from './projectArtFloatStore.js';
import {
  buildCollectionMenuItems,
  buildCollectionsHeaderMenuItems,
  buildExternalLibrariesHeaderMenuItems,
  buildFolderMenuItems,
  buildGalleryBackgroundMenuItems,
  buildImageMenuItems,
  buildProjectLibraryHeaderMenuItems,
} from './projectArtMenus.js';
import { ColumnResizeHandle } from './projectArtPanelChrome.jsx';
import { autoTagsForImport, resolveImportFolder } from './importPlacement.js';
import {
  PROJECT_ART_LEFT_MAX,
  PROJECT_ART_LEFT_MIN,
  PROJECT_ART_RIGHT_MAX,
  PROJECT_ART_RIGHT_MIN,
  clamp,
} from './projectArtPanelHelpers.js';
import {
  deselectAll,
  getPrimarySelectedItem,
  getSelectedItems,
  getLibraryTagCounts,
  getVisibleEntries,
  copyExternalItemToProjectArt,
  openCollection,
  openExternalLibrary,
  openFolder,
  projectArtBootstrap,
  projectArtCopy,
  projectArtCreateCollection,
  projectArtDelete,
  projectArtDeleteCollection,
  projectArtImportImage,
  projectArtMkdir,
  projectArtMove,
  projectArtOpenInExplorer,
  projectArtRename,
  projectArtUpdateCollection,
  projectArtUpdateItem,
  rangeShift,
  selectAll,
  selectOnly,
  setSelection,
  setSortMode,
  setViewAll,
  setViewFavorites,
  setViewRecent,
  setViewTag,
  setExpandedPath,
  subscribeProjectArt,
  getProjectArtState,
  toggleCtrl,
  toggleExpandedPath,
  search as projectArtSearch,
  searchExternal as projectArtSearchExternal,
  googleDriveAddLibrary,
  googleDriveConnect,
  googleDriveDisconnect,
  googleDriveRefreshLibrary,
  googleDriveRemoveLibrary,
  loadMoreExternalFolder,
  refreshExternalLibraries,
} from './projectArtStore.js';
import { folderAncestorPaths } from '../assets/revealAssetFolder.js';
import { ArtGallery } from './ProjectArtGallery.jsx';
import { GenerationReferencesTray } from './GenerationReferencesTray.jsx';
import { ArtPreviewDetail } from './ArtPreviewDetail.jsx';

export function ProjectArtLibraryPanel() {
  const [store, setStore] = useState(() => getProjectArtState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const { confirm, prompt } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { notify, setStatus } = useAssetBrowser();
  const fileRef = useRef(null);
  const loadedRef = useRef(false);
  const rootRef = useRef(null);
  const [leftW, setLeftW] = useState(220);
  const [rightW, setRightW] = useState(360);
  const [collectionDropTarget, setCollectionDropTarget] = useState(null);
  const folderDrop = useProjectArtFolderDrop({ items: store.library.items, notify, setStatus });

  useEffect(() => subscribeProjectArt(setStore), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);
  useEffect(() => {
    if (loadedRef.current) return undefined;
    loadedRef.current = true;
    projectArtBootstrap().catch((err) => notify(err.message));
    return undefined;
  }, [notify]);
  // Re-sync Drive auth/libraries when returning to the panel (tokens may change out-of-band).
  useEffect(() => {
    refreshExternalLibraries().catch(() => {});
    const onFocus = () => {
      refreshExternalLibraries().catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    if (aiUi.generationReferencesWarning) {
      notify(aiUi.generationReferencesWarning);
      clearGenerationReferencesWarning();
    }
  }, [aiUi.generationReferencesWarning, notify]);

  const entries = useMemo(() => getVisibleEntries(), [store]);
  const primary = getPrimarySelectedItem();
  const selectedItems = getSelectedItems();
  const thumbSize = Number(aiUi.libraryThumbSize) || LIBRARY_THUMB_SIZE_DEFAULT;
  const libraryCollections = store.library.collections;
  const collections = useMemo(() => libraryCollections || [], [libraryCollections]);

  const tagCounts = useMemo(() => getLibraryTagCounts(), [store.library]);

  const itemCount = useMemo(
    () => entries.filter((e) => e.type === 'file').length,
    [entries],
  );
  const selectedCount = store.selectedIds.length;

  const activeExternalLib = useMemo(
    () => (store.externalLibraries || []).find((l) => l.id === store.activeExternalLibraryId) || null,
    [store.externalLibraries, store.activeExternalLibraryId],
  );

  const breadcrumb = useMemo(() => {
    if (store.viewMode === 'favorites') return [{ label: 'Favorites', path: null }];
    if (store.viewMode === 'all') return [{ label: 'All Assets', path: null }];
    if (store.viewMode === 'recent') return [{ label: 'Recent', path: null }];
    if (store.viewMode === 'tag') {
      return [{ label: `Tag: ${store.tagFilter || '…'}`, path: null }];
    }
    if (store.viewMode === 'collection') {
      const col = collections.find((c) => c.id === store.activeCollectionId);
      return [{ label: col?.name || 'Collection', path: null }];
    }
    if (store.librarySource === 'gdrive' && activeExternalLib) {
      const parts = String(store.currentFolder || '').split('/').filter(Boolean);
      const crumbs = [{ label: activeExternalLib.name || 'Google Drive', path: '' }];
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        crumbs.push({ label: part, path: acc });
      }
      return crumbs;
    }
    const parts = String(store.currentFolder || '').split('/').filter(Boolean);
    const crumbs = [{ label: 'Project Art', path: '' }];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      crumbs.push({ label: part, path: acc });
    }
    return crumbs;
  }, [
    store.viewMode, store.currentFolder, store.activeCollectionId, store.tagFilter,
    store.librarySource, collections, activeExternalLib,
  ]);

  const runFolderAction = useCallback(async (action, node) => {
    try {
      if (action === 'open') {
        if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
          await openExternalLibrary(store.activeExternalLibraryId, node?.path || '');
        } else {
          await openFolder(node?.path || '');
        }
        return;
      }
      if (store.librarySource === 'gdrive'
        && (action === 'new' || action === 'rename' || action === 'move'
          || action === 'copy' || action === 'delete' || action === 'explorer')) {
        notify('Google Drive libraries are read-only');
        return;
      }
      if (action === 'new') {
        const name = await prompt('New folder name', {
          title: 'New Folder',
          initialValue: 'New Folder',
        });
        if (!name) return;
        const path = node?.path ? `${node.path}/${name}` : name;
        await projectArtMkdir({ path });
        if (node?.path) setExpandedPath(node.path, true);
        await openFolder(path);
        setStatus(`Created folder “${name}”`);
        return;
      }
      if (action === 'rename') {
        if (!node?.path) return;
        const name = await prompt('Rename folder', {
          title: 'Rename',
          initialValue: node.name,
        });
        if (!name || name === node.name) return;
        await projectArtRename({ path: node.path, newName: name });
        const parent = node.path.includes('/')
          ? node.path.slice(0, node.path.lastIndexOf('/'))
          : '';
        await openFolder(parent ? `${parent}/${name}` : name);
        setStatus(`Renamed to “${name}”`);
        return;
      }
      if (action === 'move' || action === 'copy') {
        if (!node?.path) return;
        const toDir = await prompt('Destination folder path (blank = root)', {
          title: action === 'move' ? 'Move Folder' : 'Copy Folder',
          initialValue: '',
        });
        if (toDir == null) return;
        const dest = String(toDir).trim();
        if (action === 'move') {
          await projectArtMove({ from: node.path, toDir: dest });
          await openFolder(dest ? `${dest}/${node.name}` : node.name);
          setStatus(`Moved “${node.name}”`);
        } else {
          await projectArtCopy({ from: node.path, toDir: dest });
          await openFolder(dest);
          setStatus(`Copied “${node.name}”`);
        }
        return;
      }
      if (action === 'delete') {
        if (!node?.path) return;
        const ok = await confirm(`Delete folder “${node.name}” and its contents?`, {
          title: 'Delete folder',
          confirmLabel: 'Delete',
          tone: 'warning',
        });
        if (!ok) return;
        await projectArtDelete({ path: node.path, recursive: true });
        await openFolder('');
        setStatus(`Deleted “${node.name}”`);
        return;
      }
      if (action === 'explorer') {
        await projectArtOpenInExplorer({ path: node?.path || '' });
      }
      if (action === 'refresh') {
        if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
          await googleDriveRefreshLibrary(store.activeExternalLibraryId);
        } else {
          await openFolder(store.currentFolder || '');
        }
      }
      if (action === 'import') {
        if (store.librarySource === 'gdrive') {
          notify('Google Drive libraries are read-only');
          return;
        }
        fileRef.current?.click();
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    confirm, prompt, notify, setStatus, store.currentFolder,
    store.librarySource, store.activeExternalLibraryId,
  ]);

  // Button and drag-and-drop share this: file into the viewed folder (or Imports), tag from folder + filename.
  const importTargetFolder = resolveImportFolder({
    viewMode: store.viewMode,
    currentFolder: store.currentFolder,
  });
  const importTargetLabel = `“${importTargetFolder}”`;
  const importFiles = useCallback(async (files) => {
    if (store.librarySource === 'gdrive') {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return;
    }
    let done = 0;
    for (const file of files) {
      try {
        await projectArtImportImage({
          folder: importTargetFolder,
          file,
          title: file.name.replace(/\.[^.]+$/, ''),
          tags: autoTagsForImport({ folder: importTargetFolder, fileName: file.name }),
        });
        done += 1;
      } catch (err) {
        notify(err.message);
      }
    }
    if (done) setStatus(`Imported ${done} file(s) into ${importTargetFolder}`);
  }, [store.librarySource, importTargetFolder, notify, setStatus]);

  const resolveCollectionEligibleFromItems = useCallback((items) => {
    const rawIds = (items || []).map((it) => it?.id).filter(Boolean);
    const eligible = filterCollectionEligibleIds(rawIds, store.library.items || []);
    if (!rawIds.length) return [];
    if (!eligible.length) {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return [];
    }
    if (eligible.length < rawIds.length) {
      notify('Skipped read-only / Drive items — only local Project Art images can join collections');
    }
    return eligible;
  }, [notify, store.library.items]);

  const resolveDroppedArtIds = useCallback((dataTransfer) => {
    const rawIds = readProjectArtItemIds(dataTransfer);
    const eligible = filterCollectionEligibleIds(rawIds, store.library.items || []);
    if (!rawIds.length) return [];
    if (!eligible.length) {
      notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      return [];
    }
    if (eligible.length < rawIds.length) {
      notify('Skipped read-only / Drive items — only local Project Art images can join collections');
    }
    return eligible;
  }, [notify, store.library.items]);

  const runCollectionAction = useCallback(async (action, col) => {
    if (!col) return;
    try {
      if (action === 'open') {
        openCollection(col.id);
        return;
      }
      if (action === 'rename') {
        const name = await prompt('Rename collection', {
          title: 'Rename Collection',
          initialValue: col.name,
        });
        if (!name || name === col.name) return;
        await projectArtUpdateCollection({ id: col.id, patch: { name } });
        setStatus(`Renamed collection to “${name}”`);
        return;
      }
      if (action === 'add-selection') {
        const ids = resolveCollectionEligibleFromItems(selectedItems);
        if (!ids.length) return;
        const merged = [...new Set([...(col.itemIds || []), ...ids])];
        await projectArtUpdateCollection({ id: col.id, patch: { itemIds: merged } });
        setStatus(`Added ${ids.length} item(s) to “${col.name}”`);
        return;
      }
      if (action === 'delete') {
        const ok = await confirm(`Delete collection “${col.name}”?`, {
          title: 'Delete collection',
          confirmLabel: 'Delete',
          tone: 'warning',
        });
        if (!ok) return;
        await projectArtDeleteCollection({ id: col.id });
        setStatus(`Deleted collection “${col.name}”`);
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, prompt, notify, setStatus, selectedItems, resolveCollectionEligibleFromItems]);

  const onCollectionDragOver = useCallback((event, targetKey) => {
    if (!hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setCollectionDropTarget(targetKey);
  }, []);

  const onCollectionDragLeave = useCallback((event, targetKey) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setCollectionDropTarget((cur) => (cur === targetKey ? null : cur));
  }, []);

  const onDropOnCollection = useCallback(async (event, col) => {
    event.preventDefault();
    setCollectionDropTarget(null);
    if (!col) return;
    const ids = resolveDroppedArtIds(event.dataTransfer);
    if (!ids.length) return;
    try {
      const merged = [...new Set([...(col.itemIds || []), ...ids])];
      await projectArtUpdateCollection({ id: col.id, patch: { itemIds: merged } });
      setStatus(`Added ${ids.length} item(s) to “${col.name}”`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, resolveDroppedArtIds, setStatus]);

  const onDropOnNewCollection = useCallback(async (event) => {
    event.preventDefault();
    setCollectionDropTarget(null);
    const ids = resolveDroppedArtIds(event.dataTransfer);
    if (!ids.length) return;
    const name = await prompt('Collection name', {
      title: 'New Collection',
      initialValue: 'New Collection',
    });
    if (!name) return;
    try {
      const res = await projectArtCreateCollection({ name, itemIds: ids });
      if (res.id) openCollection(res.id);
      setStatus(`Created collection “${name}” with ${ids.length} item(s)`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, prompt, resolveDroppedArtIds, setStatus]);

  const selectionTargetsFor = useCallback((item) => (
    selectedItems.some((s) => s.id === item.id) ? selectedItems : [item]
  ), [selectedItems]);

  const runItemAction = useCallback(async (action, item, extra = null) => {
    if (!item) return;
    try {
      if (action === 'open-preview') {
        selectOnly(item.id);
        openProjectArtFloat(item);
        return;
      }
      if (action === 'navigate-folder') {
        const rel = item.relativePath || '';
        const folder = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
        // The tree only opens the current folder by itself, so open its parents too.
        for (const parent of folderAncestorPaths(folder)) setExpandedPath(parent, true);
        await openFolder(folder);
        selectOnly(item.id);
        setStatus(`Opened “${folder || 'Project Art'}”`);
        return;
      }
      if (action === 'add-refs') {
        const targets = selectionTargetsFor(item);
        addItemsAsGenerationReferences(targets);
        setStatus(
          targets.length === 1
            ? 'Added to Generation References'
            : `Added ${targets.length} references`,
        );
        return;
      }
      if (action === 'send-generation') {
        const targets = selectionTargetsFor(item);
        const promptText = (
          item.generationPrompt
          || item.originalGenerationPrompt
          || targets.find((t) => t.generationPrompt || t.originalGenerationPrompt)?.generationPrompt
          || targets.find((t) => t.originalGenerationPrompt)?.originalGenerationPrompt
          || ''
        ).trim();
        const res = await sendProjectArtToGeneration({
          promptText,
          items: targets,
          trayRefs: aiUi.generationReferences,
          folderPath: store.currentFolder || '',
          promptId: item.associatedPromptIds?.[0] || null,
          assetCategory: item.provenance?.assetCategory || null,
          tileHorizontal: Boolean(item.provenance?.tileHorizontal),
          tileVertical: Boolean(item.provenance?.tileVertical),
        });
        if (res?.message) setStatus(res.message);
        return;
      }
      if (action === 'send-meshy') {
        const targets = selectionTargetsFor(item);
        const res = await sendProjectArtToMeshy({
          item: targets[0],
          items: targets,
          folderPath: store.currentFolder || '',
        });
        if (res?.message) setStatus(res.message);
        return;
      }
      if (action === 'copy-to-project-art') {
        const targets = selectionTargetsFor(item).filter((t) => t.source === 'gdrive');
        if (!targets.length) {
          notify('Select a Google Drive image to copy');
          return;
        }
        const folder = await prompt('Destination Project Art folder (blank = root)', {
          title: 'Copy to Project Art Library',
          initialValue: '',
        });
        if (folder == null) return;
        for (const t of targets) {
          await copyExternalItemToProjectArt(t, String(folder).trim());
        }
        setStatus(`Copied ${targets.length} image(s) into Project Art`);
        return;
      }
      if (action === 'favorite') {
        const targets = selectionTargetsFor(item).filter(
          (t) => t.source !== 'gdrive' && !t.readOnly,
        );
        if (!targets.length) {
          notify('Google Drive libraries are read-only — Copy to Project Art first');
          return;
        }
        const nextFavorite = !item.favorite;
        for (const t of targets) {
          await projectArtUpdateItem(t.id, { favorite: nextFavorite });
        }
        return;
      }
      if (action === 'move' || action === 'copy') {
        if (item.source === 'gdrive' || item.readOnly) {
          notify('Google Drive libraries are read-only — use Copy to Project Art Library');
          return;
        }
        const targets = selectionTargetsFor(item);
        const toDir = await prompt('Destination folder path (blank = root)', {
          title: action === 'move' ? 'Move to Folder' : 'Copy to Folder',
          initialValue: store.currentFolder || '',
        });
        if (toDir == null) return;
        const dest = String(toDir).trim();
        for (const t of targets) {
          if (action === 'move') {
            await projectArtMove({ from: t.relativePath, toDir: dest });
          } else {
            await projectArtCopy({ from: t.relativePath, toDir: dest });
          }
        }
        await openFolder(dest);
        setStatus(
          action === 'move'
            ? `Moved ${targets.length} image(s)`
            : `Copied ${targets.length} image(s)`,
        );
        return;
      }
      if (action === 'add-to-collection') {
        const collectionId = extra;
        if (!collectionId) return;
        const col = (store.library.collections || []).find((c) => c.id === collectionId);
        if (!col) return;
        const ids = resolveCollectionEligibleFromItems(selectionTargetsFor(item));
        if (!ids.length) return;
        const merged = [...new Set([...(col.itemIds || []), ...ids])];
        await projectArtUpdateCollection({ id: collectionId, patch: { itemIds: merged } });
        setStatus(`Added ${ids.length} item(s) to “${col.name}”`);
        return;
      }
      if (action === 'new-collection') {
        const ids = resolveCollectionEligibleFromItems(selectionTargetsFor(item));
        if (!ids.length) return;
        const name = await prompt('Collection name', {
          title: 'New Collection',
          initialValue: 'New Collection',
        });
        if (!name) return;
        const res = await projectArtCreateCollection({ name, itemIds: ids });
        if (res.id) openCollection(res.id);
        setStatus(`Created collection “${name}” with ${ids.length} item(s)`);
        return;
      }
      if (action === 'rename' || action === 'delete' || action === 'explorer') {
        if (item.source === 'gdrive' || item.readOnly) {
          notify('Google Drive libraries are read-only — Copy to Project Art Library first');
          return;
        }
      }
      if (action === 'rename') {
        const name = await prompt('Rename image', {
          title: 'Rename',
          initialValue: item.relativePath.split('/').pop() || item.title,
        });
        if (!name || name === item.relativePath.split('/').pop()) return;
        await projectArtRename({ path: item.relativePath, newName: name });
        await openFolder(store.currentFolder || '');
        setStatus(`Renamed to “${name}”`);
        return;
      }
      if (action === 'delete') {
        const targets = selectionTargetsFor(item);
        const label = targets.length === 1
          ? `Delete “${targets[0].title}”?`
          : `Delete ${targets.length} images?`;
        const ok = await confirm(label, {
          title: 'Delete',
          confirmLabel: 'Delete',
          tone: 'warning',
        });
        if (!ok) return;
        for (const t of targets) {
          await projectArtDelete({ path: t.relativePath });
        }
        await openFolder(store.currentFolder || '');
        setStatus(`Deleted ${targets.length} image(s)`);
        return;
      }
      if (action === 'explorer') {
        await projectArtOpenInExplorer({ path: item.relativePath });
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    confirm, prompt, notify, setStatus, selectionTargetsFor,
    resolveCollectionEligibleFromItems,
    store.currentFolder, store.library.collections, aiUi.generationReferences,
  ]);

  const openSelectedItemMenu = useCallback((event) => {
    if (!selectedItems.length) {
      suppressNativeImageMenu(event);
      return;
    }
    const item = primary || selectedItems[0];
    openFromEvent(event, buildImageMenuItems({
      item,
      multiCount: selectedItems.length,
      collections,
      run: (action, extra) => runItemAction(action, item, extra),
    }));
  }, [selectedItems, primary, collections, openFromEvent, runItemAction]);

  const openGalleryPaneMenu = useCallback((event) => {
    if (selectedItems.length) {
      openSelectedItemMenu(event);
      return;
    }
    openFromEvent(event, buildGalleryBackgroundMenuItems({
      hasFolder: Boolean(store.currentFolder) && store.viewMode === 'folder',
      run: (action) => runFolderAction(action, {
        path: store.currentFolder || '',
        name: store.currentFolder?.split('/').pop() || 'Project Art',
      }),
    }));
  }, [
    selectedItems.length, openSelectedItemMenu, openFromEvent,
    store.currentFolder, store.viewMode, runFolderAction,
  ]);

  const createNewCollection = useCallback(async () => {
    const itemIds = selectedItems.length
      ? resolveCollectionEligibleFromItems(selectedItems)
      : [];
    if (selectedItems.length && !itemIds.length) return;
    const name = await prompt('Collection name', {
      title: 'New Collection',
      initialValue: 'New Collection',
    });
    if (!name) return;
    try {
      const res = await projectArtCreateCollection({ name, itemIds });
      if (res.id) openCollection(res.id);
      setStatus(
        itemIds.length
          ? `Created collection “${name}” with ${itemIds.length} item(s)`
          : `Created collection “${name}”`,
      );
    } catch (err) {
      notify(err.message);
    }
  }, [prompt, selectedItems, resolveCollectionEligibleFromItems, setStatus, notify]);

  const addExternalLibrary = useCallback(async () => {
    const url = await prompt('Google Drive folder URL', {
      title: 'Add Google Drive Folder',
      initialValue: '',
      placeholder: 'https://drive.google.com/drive/folders/…',
    });
    if (!url) return;
    try {
      setStatus('Adding Google Drive folder…');
      const res = await googleDriveAddLibrary(url);
      setStatus(`Connected “${res.library?.name || 'Google Drive'}”`);
      if (res.library?.id) {
        await openExternalLibrary(res.library.id, '');
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [prompt, setStatus, notify]);

  return (
    <div
      ref={rootRef}
      className="bb-project-art"
      style={{
        '--bb-pa-left-w': `${leftW}px`,
        '--bb-pa-right-w': `${rightW}px`,
        '--bb-pa-thumb-size': `${thumbSize}px`,
      }}
    >
      <aside className="bb-panel-chrome bb-project-art__nav">
        <div
          className="bb-panel-chrome__head"
          onContextMenu={(event) => {
            openFromEvent(event, buildFolderMenuItems({
              node: { path: '', name: 'Project Art' },
              isRoot: true,
              run: (action) => runFolderAction(action, { path: '', name: 'Project Art' }),
            }));
          }}
        >
          <span className="bb-panel-chrome__title">Library</span>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={async () => {
              const name = await prompt('New folder name', {
                title: 'New Folder',
                initialValue: 'New Folder',
              });
              if (!name) return;
              const parent = store.currentFolder || '';
              const path = parent ? `${parent}/${name}` : name;
              try {
                await projectArtMkdir({ path });
                await openFolder(path);
                setStatus(`Created folder “${name}”`);
              } catch (err) {
                notify(err.message);
              }
            }}
          >
            New
          </button>
        </div>
        <div className="bb-panel-chrome__body bb-project-art__nav-body">
          <div
            className="bb-project-art__nav-section"
            {...tutorialProps('projectArt.nav.filters')}
            onContextMenu={(event) => {
              if (!event.target.closest('.bb-project-art__nav-section-title')) return;
              openFromEvent(event, buildProjectLibraryHeaderMenuItems({
                run: (action) => {
                  if (action === 'all') setViewAll();
                  if (action === 'recent') setViewRecent();
                  if (action === 'favorites') setViewFavorites();
                },
              }));
            }}
          >
            <span className="bb-project-art__nav-section-title">Project Library</span>
            <ul className="bb-project-art__filter-list">
              <li>
                <button
                  type="button"
                  className={`bb-project-art__filter${store.viewMode === 'all' ? ' is-active' : ''}`}
                  onClick={() => setViewAll()}
                >
                  All Assets
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`bb-project-art__filter${store.viewMode === 'recent' ? ' is-active' : ''}`}
                  onClick={() => setViewRecent()}
                >
                  Recent
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className={`bb-project-art__filter${store.viewMode === 'favorites' ? ' is-active' : ''}`}
                  onClick={() => setViewFavorites()}
                >
                  Favorites
                </button>
              </li>
            </ul>
          </div>

          <div
            className="bb-project-art__nav-section"
            onContextMenu={(event) => {
              if (!event.target.closest('.bb-project-art__nav-section-title')) return;
              openFromEvent(event, buildFolderMenuItems({
                node: { path: '', name: 'Project Art' },
                isRoot: true,
                run: (action) => runFolderAction(action, { path: '', name: 'Project Art' }),
              }));
            }}
          >
            <span className="bb-project-art__nav-section-title">Projects</span>
            <FolderTree
              nodes={store.tree}
              currentFolder={store.librarySource === 'local' ? store.currentFolder : null}
              expandedPaths={store.expandedPaths}
              viewMode={store.viewMode}
              onOpen={(path) => openFolder(path).catch((err) => notify(err.message))}
              onToggle={toggleExpandedPath}
              {...folderDrop.treeProps}
              onContextMenu={(event, node) => {
                openFromEvent(event, buildFolderMenuItems({
                  node,
                  isRoot: !node?.path,
                  run: (action) => runFolderAction(action, node),
                }));
              }}
            />
          </div>

          <div
            className="bb-project-art__nav-section"
            {...tutorialProps('projectArt.nav.externalLibraries')}
          >
            <div
              className="bb-project-art__collections-head"
              onContextMenu={(event) => {
                if (event.target.closest('button')) return;
                openFromEvent(event, buildExternalLibrariesHeaderMenuItems({
                  authenticated: Boolean(store.externalAuth?.authenticated),
                  configured: Boolean(store.externalAuth?.configured),
                  run: (action) => {
                    if (action === 'add') addExternalLibrary();
                    if (action === 'refresh') {
                      refreshExternalLibraries()
                        .then(() => setStatus('Refreshed external libraries'))
                        .catch((err) => notify(err.message));
                    }
                    if (action === 'connect') {
                      googleDriveConnect()
                        .then((res) => notify(res?.message || 'Finish Google sign-in in the browser, then return here.'))
                        .catch((err) => notify(err.message));
                    }
                    if (action === 'disconnect') {
                      googleDriveDisconnect()
                        .then(() => setStatus('Google account disconnected'))
                        .catch((err) => notify(err.message));
                    }
                  },
                }));
              }}
            >
              <span className="bb-project-art__nav-section-title">External Libraries</span>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                onClick={() => addExternalLibrary()}
              >
                Add
              </button>
            </div>
            <div className="bb-project-art__ext-auth bb-muted">
              {store.externalAuth?.authenticated
                ? 'Google: connected (read-only)'
                : store.externalAuth?.configured
                  ? 'Google: not signed in'
                  : 'Google: OAuth not configured'}
              {!store.externalAuth?.authenticated && store.externalAuth?.configured && (
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={store.busy}
                  onClick={async () => {
                    try {
                      setStatus('Checking Google Drive sign-in…');
                      // Tokens may already exist from a prior sign-in; sync UI before opening OAuth.
                      const status = await refreshExternalLibraries();
                      if (status?.authenticated) {
                        notify('Google account is already connected');
                        setStatus('Google: connected (read-only)');
                        return;
                      }
                      setStatus('Opening Google sign-in…');
                      const res = await googleDriveConnect();
                      if (res?.alreadyAuthenticated) {
                        notify('Google account is already connected');
                      } else {
                        notify(res.message || 'Finish Google sign-in in the browser, then return here.');
                      }
                      setStatus(res?.alreadyAuthenticated
                        ? 'Google: connected (read-only)'
                        : 'Waiting for Google sign-in…');
                    } catch (err) {
                      notify(err.message || String(err));
                      setStatus('Google sign-in failed');
                    }
                  }}
                >
                  Connect Google Account
                </button>
              )}
              {store.externalAuth?.authenticated && (
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  onClick={() => {
                    googleDriveDisconnect()
                      .then(() => setStatus('Google account disconnected'))
                      .catch((err) => notify(err.message));
                  }}
                >
                  Disconnect
                </button>
              )}
              {!store.externalAuth?.configured && (
                <span title={store.externalAuth?.setupHint || ''}>
                  {store.externalAuth?.setupHint
                    || 'Create a Desktop OAuth client, enable Drive API, save .google-drive-oauth.json'}
                </span>
              )}
            </div>
            <ul className="bb-project-art__collection-list">
              {(store.externalLibraries || []).map((lib) => {
                const active = store.librarySource === 'gdrive'
                  && store.activeExternalLibraryId === lib.id;
                return (
                  <li key={lib.id}>
                    <button
                      type="button"
                      className={`bb-project-art__collection${active ? ' is-active' : ''}`}
                      onClick={async () => {
                        try {
                          if (!store.externalAuth?.authenticated) {
                            await refreshExternalLibraries();
                          }
                          await openExternalLibrary(lib.id, '');
                        } catch (err) {
                          notify(err.message);
                        }
                      }}
                      onContextMenu={(event) => {
                        openFromEvent(event, [
                          {
                            id: 'open',
                            label: 'Open Library',
                            onSelect: () => openExternalLibrary(lib.id, '')
                              .catch((err) => notify(err.message)),
                          },
                          {
                            id: 'refresh',
                            label: 'Refresh Folder',
                            onSelect: () => googleDriveRefreshLibrary(lib.id)
                              .then(() => setStatus(`Refreshed “${lib.name}”`))
                              .catch((err) => notify(err.message)),
                          },
                          {
                            id: 'browser',
                            label: 'Open in Google Drive',
                            onSelect: () => {
                              const href = lib.webViewLink || lib.sourceUrl;
                              if (href) window.open(href, '_blank', 'noopener,noreferrer');
                            },
                          },
                          { id: 'sep', separator: true },
                          {
                            id: 'remove',
                            label: 'Remove Library',
                            danger: true,
                            onSelect: () => googleDriveRemoveLibrary(lib.id)
                              .then(() => setStatus(`Removed “${lib.name}”`))
                              .catch((err) => notify(err.message)),
                          },
                        ]);
                      }}
                      title={lib.sourceUrl || lib.folderId}
                    >
                      {lib.name || 'Google Drive'}
                    </button>
                  </li>
                );
              })}
              {!(store.externalLibraries || []).length && (
                <li className="bb-muted" style={{ padding: '4px 8px', fontSize: 12 }}>
                  Add a Google Drive folder URL to browse shared concept art.
                </li>
              )}
            </ul>
          </div>

          <div className="bb-project-art__nav-section" {...tutorialProps('projectArt.nav.collections')}>
            <div className="bb-project-art__collections">
            <div
              className="bb-project-art__collections-head"
              onContextMenu={(event) => {
                if (event.target.closest('button')) return;
                openFromEvent(event, buildCollectionsHeaderMenuItems({
                  run: (action) => {
                    if (action === 'new') createNewCollection();
                  },
                }));
              }}
            >
              <span className="bb-project-art__nav-section-title">Collections</span>
              <button
                type="button"
                className={`bb-btn bb-btn--ghost bb-project-art__collection-new${
                  collectionDropTarget === 'new' ? ' is-drop-target' : ''
                }`}
                title="New collection — or drop images here"
                onClick={() => createNewCollection()}
                onDragOver={(e) => onCollectionDragOver(e, 'new')}
                onDragLeave={(e) => onCollectionDragLeave(e, 'new')}
                onDrop={onDropOnNewCollection}
              >
                New
              </button>
            </div>
            <ul className="bb-project-art__collection-list">
              {collections.map((col) => (
                <li key={col.id}>
                  <button
                    type="button"
                    className={`bb-project-art__collection${
                      store.viewMode === 'collection' && store.activeCollectionId === col.id
                        ? ' is-active'
                        : ''
                    }${collectionDropTarget === col.id ? ' is-drop-target' : ''}`}
                    title="Open — or drop images to add"
                    onClick={() => openCollection(col.id)}
                    onContextMenu={(event) => {
                      openFromEvent(event, buildCollectionMenuItems({
                        col,
                        hasSelection: selectedItems.length > 0,
                        run: (action) => runCollectionAction(action, col),
                      }));
                    }}
                    onDragOver={(e) => onCollectionDragOver(e, col.id)}
                    onDragLeave={(e) => onCollectionDragLeave(e, col.id)}
                    onDrop={(e) => onDropOnCollection(e, col)}
                  >
                    <span>{col.name}</span>
                    <span className="bb-muted">{(col.itemIds || []).length}</span>
                  </button>
                  {store.activeCollectionId === col.id && store.viewMode === 'collection' && (
                    <div className="bb-project-art__collection-tools">
                      <button
                        type="button"
                        className="bb-btn bb-btn--ghost"
                        onClick={async () => {
                          await runCollectionAction('delete', col);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            </div>
          </div>

          <div
            className="bb-project-art__nav-section"
            {...tutorialProps('projectArt.nav.tags')}
            onContextMenu={suppressNativeImageMenu}
          >
            <span className="bb-project-art__nav-section-title">Tags</span>
            <ul className="bb-project-art__filter-list">
              {tagCounts.length === 0 && (
                <li className="bb-muted">No tags yet</li>
              )}
              {tagCounts.map(({ tag, count }) => (
                <li key={tag}>
                  <button
                    type="button"
                    className={`bb-project-art__filter${
                      store.viewMode === 'tag' && store.tagFilter === tag ? ' is-active' : ''
                    }`}
                    onClick={() => setViewTag(tag)}
                    onContextMenu={suppressNativeImageMenu}
                  >
                    <span>{tag}</span>
                    <span className="bb-muted">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      <ColumnResizeHandle
        ariaLabel="Resize folders column"
        onDelta={(delta) => setLeftW((w) => clamp(w + delta, PROJECT_ART_LEFT_MIN, PROJECT_ART_LEFT_MAX))}
      />

      <section className="bb-panel-chrome bb-project-art__center">
        <div
          className="bb-panel-chrome__head bb-project-art__center-head"
          onContextMenu={(event) => {
            if (event.target.closest('button, input, select, textarea, a')) return;
            openGalleryPaneMenu(event);
          }}
        >
          <nav className="bb-project-art__breadcrumb" aria-label="Path">
            {breadcrumb.map((crumb, i) => (
              <span key={`${crumb.path}-${crumb.label}`} className="bb-project-art__crumb">
                {i > 0 && <span className="bb-muted"> / </span>}
                {crumb.path != null ? (
                  <button
                    type="button"
                    className="bb-project-art__crumb-btn"
                    onClick={() => {
                      if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
                        openExternalLibrary(store.activeExternalLibraryId, crumb.path)
                          .catch((err) => notify(err.message));
                      } else {
                        openFolder(crumb.path).catch((err) => notify(err.message));
                      }
                    }}
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
          <div className="bb-project-art__toolbar">
            <input
              className="bb-input bb-project-art__search"
              placeholder="Search…"
              value={store.searchQuery}
              onChange={(e) => {
                const q = e.target.value;
                if (store.librarySource === 'gdrive') {
                  // Client-side filter of the currently loaded Drive folder page.
                  projectArtSearchExternal(q);
                } else {
                  projectArtSearch(q).catch((err) => notify(err.message));
                }
              }}
            />
            <select
              className="bb-select"
              value={store.sortMode}
              onChange={(e) => setSortMode(e.target.value)}
              aria-label="Sort"
            >
              <option value="name">Name</option>
              <option value="date">Date</option>
              <option value="rating">Rating</option>
            </select>
            <button
              type="button"
              className="bb-btn"
              disabled={store.busy || store.librarySource === 'gdrive'}
              title={
                store.librarySource === 'gdrive'
                  ? 'Google Drive folders are read-only — Copy to Project Art Library first'
                  : `Import images — filed in ${importTargetLabel}, tagged automatically`
              }
              onClick={() => fileRef.current?.click()}
              {...tutorialProps('projectArt.import')}
            >
              Import
            </button>
          </div>
        </div>

        <div className="bb-panel-chrome__body bb-project-art__center-body">
          <ArtGallery
            entries={entries}
            selectedIds={store.selectedIds}
            busy={store.busy}
            onSelectOnly={selectOnly}
            onToggleCtrl={toggleCtrl}
            onRangeShift={rangeShift}
            onSelectAll={selectAll}
            onDeselectAll={deselectAll}
            onSetSelection={setSelection}
            onOpenFolder={(path) => {
              if (store.librarySource === 'gdrive' && store.activeExternalLibraryId) {
                openExternalLibrary(store.activeExternalLibraryId, path)
                  .catch((err) => notify(err.message));
              } else {
                openFolder(path).catch((err) => notify(err.message));
              }
            }}
            onFolderContextMenu={(event, entry) => {
              openFromEvent(event, buildFolderMenuItems({
                node: { path: entry.path, name: entry.name },
                isRoot: false,
                readOnly: store.librarySource === 'gdrive' || entry.source === 'gdrive',
                run: (action) => runFolderAction(action, { path: entry.path, name: entry.name }),
              }));
            }}
            onItemContextMenu={(event, item) => {
              // Preserve multi-select: only replace selection when RMB target is outside it.
              if (!store.selectedIds.includes(item.id)) selectOnly(item.id);
              openFromEvent(event, buildImageMenuItems({
                item,
                multiCount: store.selectedIds.includes(item.id)
                  ? Math.max(1, store.selectedIds.length)
                  : 1,
                collections,
                run: (action, extra) => runItemAction(action, item, extra),
              }));
            }}
            onBackgroundContextMenu={openGalleryPaneMenu}
            onImportFiles={importFiles}
            onArtDragEnd={() => { setCollectionDropTarget(null); folderDrop.clear(); }}
            notify={notify}
          />
          {store.librarySource === 'gdrive' && store.externalNextPageToken && (
            <div className="bb-project-art__load-more">
              <button
                type="button"
                className="bb-btn"
                disabled={store.busy}
                onClick={() => {
                  loadMoreExternalFolder()
                    .then(() => setStatus('Loaded more Google Drive items'))
                    .catch((err) => notify(err.message));
                }}
              >
                Load more
              </button>
            </div>
          )}
        </div>

        <div className="bb-project-art__status">
          <span>
            {itemCount}
            {' '}
            item
            {itemCount === 1 ? '' : 's'}
            {' | '}
            {selectedCount}
            {' '}
            selected
          </span>
          <label className="bb-project-art__size" title="Thumbnail size">
            <span className="bb-muted">Size</span>
            <input
              type="range"
              min={LIBRARY_THUMB_SIZE_MIN}
              max={LIBRARY_THUMB_SIZE_MAX}
              step={4}
              value={thumbSize}
              onChange={(e) => setLibraryThumbSize(Number(e.target.value))}
              aria-label="Gallery thumbnail size"
            />
          </label>
        </div>

        <GenerationReferencesTray
          refs={aiUi.generationReferences}
          selectedItems={selectedItems}
          notify={notify}
          setStatus={setStatus}
          prompt={prompt}
          confirm={confirm}
          openFromEvent={openFromEvent}
        />

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            const files = [...(e.target.files || [])];
            e.target.value = '';
            if (files.length) void importFiles(files);
          }}
        />
      </section>

      <ColumnResizeHandle
        ariaLabel="Resize preview column"
        onDelta={(delta) => setRightW((w) => clamp(w - delta, PROJECT_ART_RIGHT_MIN, PROJECT_ART_RIGHT_MAX))}
      />

      <section className="bb-panel-chrome bb-project-art__detail">
        <div
          className="bb-panel-chrome__head"
          onContextMenu={openSelectedItemMenu}
        >
          <span className="bb-panel-chrome__title">Preview</span>
        </div>
        <div className="bb-panel-chrome__body bb-project-art__detail-body">
          <ArtPreviewDetail
            item={primary}
            selectedItems={selectedItems}
            trayRefs={aiUi.generationReferences}
            selectedTemplateId={aiUi.selectedPromptTemplateId}
            currentFolder={store.currentFolder}
            collections={collections}
            busy={store.busy}
            notify={notify}
            setStatus={setStatus}
            openFromEvent={openFromEvent}
            runItemAction={runItemAction}
          />
        </div>
      </section>
    </div>
  );
}
