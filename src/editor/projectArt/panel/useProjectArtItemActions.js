// Part of ProjectArtLibraryPanel, grouped by concern. Called once from ProjectArtLibraryPanel.jsx.
import { useCallback } from 'react';
import { suppressNativeImageMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../../assets/AssetBrowserContext.jsx';
import { useLayout } from '../../layout/LayoutContext.jsx';
import { sendArtItemsToWhiteboard } from '../../canvas/sendToWhiteboard.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
  sendProjectArtToMeshy,
  sendProjectArtToTripo,
} from '../generationHandoff.js';
import { openProjectArtFloat } from '../projectArtFloatStore.js';
import {
  buildGalleryBackgroundMenuItems,
  buildImageMenuItems,
} from '../projectArtMenus.js';
import {
  copyExternalItemToProjectArt,
  openCollection,
  openFolder,
  projectArtCopy,
  projectArtCreateCollection,
  projectArtDelete,
  projectArtMove,
  projectArtOpenInExplorer,
  projectArtRename,
  projectArtUpdateCollection,
  projectArtUpdateItem,
  selectOnly,
  setExpandedPath,
} from '../projectArtStore.js';
import { folderAncestorPaths } from '../../assets/revealAssetFolder.js';

export function useProjectArtItemActions({
  store,
  aiUi,
  selectedItems,
  primary,
  collections,
  confirm,
  prompt,
  notify,
  setStatus,
  openFromEvent,
  runFolderAction,
  resolveCollectionEligibleFromItems,
}) {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { setWorkspace } = useLayout();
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
      if (action === 'send-whiteboard') {
        const targets = selectionTargetsFor(item);
        const res = await sendArtItemsToWhiteboard(targets, {
          registry,
          refreshRegistry,
          setWorkspace,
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
      if (action === 'send-tripo') {
        const targets = selectionTargetsFor(item);
        const res = await sendProjectArtToTripo({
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
    registry, refreshRegistry, setWorkspace,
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

  return {
    runItemAction,
    openSelectedItemMenu,
    openGalleryPaneMenu,
  };
}
