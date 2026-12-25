import { useCallback, useEffect, useMemo, useState } from 'react';
import { IconCategory, IconFolder } from '../../ui/icons.jsx';
import { usePersistedCollapseSet } from '../../ui/usePersistedCollapseSet.js';
import { useLayout } from './LayoutContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { filterFolderTree } from '../../assets/contentFolderSearch.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  buildFolderTree,
  countAssetsInFolder,
  DEFAULT_CONTENT_CATEGORY,
  filterFoldersForEngineVisibility,
  folderNameOf,
  folderParentOf,
  FOLDER_KIND_CATEGORY,
  getFolderIconColor,
  isBuiltinContentFolder,
  isContentCategory,
  isEngineContentFolder,
  normalizeFolderPath,
} from '../../assets/contentFolders.js';
import { normalizeIconColor } from '../../core/iconColor.js';
import { folderAncestorPaths } from '../assets/revealAssetFolder.js';
import {
  applyListMultiSelect,
  collectCollapsibleFolderPaths,
  collectNestedCollapsibleFolderPaths,
  flattenVisibleFolderPaths,
  listSelectModifiers,
} from '../selection/listMultiSelect.js';
import {
  CONTENT_BROWSER_NEST_EDGE_RATIO,
  dataTransferHasType,
  getListDropEdge,
  LIST_DROP_BEFORE,
  LIST_DROP_INTO,
  listDropEdgeClass,
} from '../dnd/listDropEdge.js';
import {
  assetIdsFromDrop,
  canDropAssetsIntoFolder,
  CONTENT_FOLDER_DRAG as FOLDER_DRAG,
  dataTransferHasAssetDrag,
  planAssetFolderMove,
} from '../assets/assetFolderDrop.js';

const EMPTY_COLLAPSED = new Set();

/**
 * Content Browser — folder navigation only.
 * Assets for the selected folder appear in Asset Viewer.
 * Right-click for New / Copy / Rename / Delete / Move / Reorder.
 * Categories are named section headers (list-order sections, not path parents).
 */
export function ContentBrowser({ docked = false, headActions = null } = {}) {
  const { layout, patch, ensurePanel } = useLayout();
  const {
    folders,
    folderMeta: folderMetaFromBrowser,
    folderTree,
    registry,
    mutateFolders,
    queryAssets,
    selectedAssetIds,
    notify,
  } = useAssetBrowser();
  const { prompt, confirm, pickColor } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet('contentBrowser');
  const [dropTarget, setDropTarget] = useState(null); // { path, edge }
  const [folderQuery, setFolderQuery] = useState('');
  const [draggingPath, setDraggingPath] = useState(null);
  const [selectedFolderPaths, setSelectedFolderPaths] = useState(() => (
    layout.contentFolder ? [layout.contentFolder] : ['Project Content/Materials']
  ));
  const [folderSelectionAnchor, setFolderSelectionAnchor] = useState(
    () => layout.contentFolder || 'Project Content/Materials',
  );

  const primaryFolder = layout.contentFolder || 'Project Content/Materials';
  const engineContentVisible = layout.engineContentVisible !== false;
  const assets = registry?.assets || [];
  const registryFolderMeta = registry?.folderMeta;
  const folderMeta = useMemo(
    () => folderMetaFromBrowser || registryFolderMeta || {},
    [folderMetaFromBrowser, registryFolderMeta],
  );
  const selectedFolderSet = useMemo(
    () => new Set(selectedFolderPaths),
    [selectedFolderPaths],
  );

  // The open folder can change from outside this tree (Navigate to Asset Folder, imports).
  // Follow it: open the folder's parents and move the tree selection. Adjusting state during
  // render (not in an effect) is React's pattern for state that derives from a changed value.
  const [followedFolder, setFollowedFolder] = useState(primaryFolder);
  if (followedFolder !== primaryFolder) {
    setFollowedFolder(primaryFolder);
    if (!selectedFolderSet.has(primaryFolder)) {
      setSelectedFolderPaths([primaryFolder]);
      setFolderSelectionAnchor(primaryFolder);
    }
    const closedParents = folderAncestorPaths(primaryFolder).filter((p) => collapsed.has(p));
    if (closedParents.length) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        for (const p of closedParents) next.delete(p);
        return next;
      });
    }
  }

  const visibleFolders = useMemo(
    () => filterFoldersForEngineVisibility(folders, engineContentVisible),
    [folders, engineContentVisible],
  );

  const tree = useMemo(() => {
    if (!engineContentVisible) {
      return buildFolderTree(visibleFolders, folderMeta);
    }
    return (Array.isArray(folderTree) && folderTree.length
      ? folderTree
      : buildFolderTree(folders, folderMeta));
  }, [folderTree, folders, folderMeta, visibleFolders, engineContentVisible]);

  const shownTree = useMemo(
    () => filterFolderTree(tree, folderQuery),
    [tree, folderQuery],
  );
  const shownCollapsed = folderQuery.trim() ? EMPTY_COLLAPSED : collapsed;

  // If Engine Content is hidden while that folder is selected, snap back to Project Content.
  useEffect(() => {
    if (engineContentVisible) return;
    if (!isEngineContentFolder(primaryFolder)) return;
    patch({ contentFolder: DEFAULT_CONTENT_CATEGORY });
  }, [engineContentVisible, primaryFolder, patch]);

  // Counts are computed once per registry/search change, not per row render: dragover fires
  // every ~50 ms and re-rendered the whole tree, which made drops lag and miss.
  const registryAssets = registry?.assets;
  const folderCounts = useMemo(() => {
    const counts = new Map();
    const assets = registryAssets || [];
    const walk = (nodes) => {
      for (const node of nodes || []) {
        counts.set(node.path, typeof queryAssets === 'function'
          ? queryAssets(node.path).length
          : countAssetsInFolder(assets, node.path));
        walk(node.children);
      }
    };
    walk(tree);
    return counts;
  }, [tree, queryAssets, registryAssets]);

  const visibleFolderPaths = useMemo(
    () => flattenVisibleFolderPaths(shownTree, shownCollapsed),
    [shownTree, shownCollapsed],
  );

  // Ignore repeat dragover events that land on the same row and edge (no re-render).
  const updateDropTarget = useCallback((next) => {
    setDropTarget((prev) => (
      (prev?.path ?? null) === (next?.path ?? null) && (prev?.edge ?? null) === (next?.edge ?? null)
        ? prev
        : next
    ));
  }, []);

  // A drag can end elsewhere (Esc, dropped on the viewport) without a dragleave on the row.
  useEffect(() => {
    const clear = () => {
      setDropTarget(null);
      setDraggingPath(null);
    };
    // Bubble phase on window runs after the row's React onDrop has read the drop target.
    window.addEventListener('dragend', clear);
    window.addEventListener('drop', clear);
    return () => {
      window.removeEventListener('dragend', clear);
      window.removeEventListener('drop', clear);
    };
  }, []);

  const selectFolder = (path, event = null) => {
    if (!path) return;
    const mods = listSelectModifiers(event);
    const multi = mods.shift || mods.ctrl || mods.alt;
    if (!event || !multi) {
      setSelectedFolderPaths([path]);
      setFolderSelectionAnchor(path);
      patch({ contentFolder: path });
      ensurePanel?.('assetViewer');
      return;
    }
    const next = applyListMultiSelect({
      orderedIds: visibleFolderPaths,
      selectedIds: selectedFolderPaths,
      anchorId: folderSelectionAnchor,
      targetId: path,
      ...mods,
    });
    setSelectedFolderPaths(next.selectedIds);
    setFolderSelectionAnchor(next.anchorId);
    const primary = next.selectedIds.includes(path)
      ? path
      : (next.selectedIds[next.selectedIds.length - 1] || primaryFolder);
    if (primary) {
      patch({ contentFolder: primary });
      ensurePanel?.('assetViewer');
    }
  };

  const toggleCollapse = (path) => {
    // Search shows every match open; don't change the saved state behind it.
    if (folderQuery.trim()) return;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const collapseAllFolders = () => {
    setCollapsed(new Set(collectCollapsibleFolderPaths(tree)));
    setAllCollapsed(true);
  };

  const expandAllFolders = () => {
    // Only expand root folders; keep nested folders collapsed.
    setCollapsed(new Set(collectNestedCollapsibleFolderPaths(tree)));
    setAllCollapsed(false);
  };

  const createFolder = async (parentPath) => {
    const underCategory = parentPath && isContentCategory(parentPath, folderMeta);
    const name = await prompt('New folder name', {
      title: underCategory ? 'New Folder in Section' : parentPath ? 'New Subfolder' : 'New Folder',
      initialValue: 'New Folder',
    });
    if (name == null) return;
    try {
      const result = await mutateFolders({
        type: 'create',
        parent: parentPath || null,
        name: String(name).trim(),
      });
      setFolderQuery('');
      if (result?.path) selectFolder(result.path);
      notify?.(
        underCategory
          ? `Created ${result.path} in ${parentPath}`
          : parentPath
            ? `Created subfolder under ${parentPath}`
            : `Created folder ${result.path}`,
        { dialog: false },
      );
    } catch (err) {
      notify?.(err.message || 'Could not create folder', { dialog: true });
    }
  };

  const createCategory = async () => {
    const hasProjectContent = isContentCategory(DEFAULT_CONTENT_CATEGORY, folderMeta)
      || folders.includes(DEFAULT_CONTENT_CATEGORY);
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: hasProjectContent ? 'New Category' : DEFAULT_CONTENT_CATEGORY,
    });
    if (name == null) return;
    try {
      const result = await mutateFolders({
        type: 'create',
        parent: null,
        name: String(name).trim() || DEFAULT_CONTENT_CATEGORY,
        kind: FOLDER_KIND_CATEGORY,
      });
      if (result?.path) selectFolder(result.path);
      notify?.(`Created category ${result.path}`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not create category', { dialog: true });
    }
  };

  const renameFolder = async (path) => {
    if (isBuiltinContentFolder(path)) {
      notify?.('Built-in folders cannot be renamed.');
      return;
    }
    const isCategory = isContentCategory(path, folderMeta);
    const current = path.includes('/') ? path.slice(path.lastIndexOf('/') + 1) : path;
    const name = await prompt(isCategory ? 'Rename category' : 'Rename folder', {
      title: isCategory ? 'Rename Category' : 'Rename Folder',
      initialValue: current,
    });
    if (name == null) return;
    try {
      const result = await mutateFolders({ type: 'rename', path, name: String(name).trim() });
      if (primaryFolder === path || primaryFolder.startsWith(`${path}/`)) {
        const next = result?.path || path;
        const suffix = primaryFolder === path ? '' : primaryFolder.slice(path.length);
        selectFolder(`${next}${suffix}`);
      }
      notify?.(`Renamed to ${result.path}`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not rename', { dialog: true });
    }
  };

  const deleteFolder = async (path) => {
    if (isBuiltinContentFolder(path)) {
      notify?.('Built-in folders cannot be deleted.');
      return;
    }
    const isCategory = isContentCategory(path, folderMeta);
    const count = countAssetsInFolder(assets, path, { recursive: true });
    if (count > 0) {
      notify?.(
        isCategory
          ? `Category is not empty (${count} asset${count === 1 ? '' : 's'}). Move assets first.`
          : `Folder is not empty (${count} asset${count === 1 ? '' : 's'}). Move assets first.`,
      );
      return;
    }
    const ok = await confirm(
      isCategory ? `Delete category “${path}”?` : `Delete folder “${path}”?`,
      {
        title: isCategory ? 'Delete Category' : 'Delete Folder',
        confirmLabel: 'Delete',
        tone: 'warning',
      },
    );
    if (!ok) return;
    try {
      await mutateFolders({ type: 'delete', path });
      if (primaryFolder === path || primaryFolder.startsWith(`${path}/`)) {
        selectFolder(folderParentOf(path) || 'Materials');
      }
      notify?.(`Deleted ${path}`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not delete', { dialog: true });
    }
  };

  // A folder move relocates a directory (and everything in it) on disk, so it asks first.
  // Moving a single asset does not: that is one file and is easy to drag back.
  const confirmFolderMove = (path, parent) => {
    const count = countAssetsInFolder(assets, path, { recursive: true });
    const dest = parent ? `“${parent}”` : 'the top level';
    const detail = count > 0
      ? ` This moves the folder on disk along with ${count} asset${count === 1 ? '' : 's'} inside it.`
      : ' This moves the folder on disk.';
    return confirm(`Move folder “${path}” to ${dest}?${detail}`, {
      title: 'Move Folder',
      confirmLabel: 'Move',
    });
  };

  const moveFolder = async (path, parent) => {
    if (!(await confirmFolderMove(path, parent))) return;
    try {
      const result = await mutateFolders({ type: 'move', path, parent });
      if (primaryFolder === path || primaryFolder.startsWith(`${path}/`)) {
        const next = result?.path || path;
        const suffix = primaryFolder === path ? '' : primaryFolder.slice(path.length);
        selectFolder(`${next}${suffix}`);
      }
      notify?.(parent ? `Moved to ${parent}` : `Moved ${result.path} to root`, { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not move folder', { dialog: true });
    }
  };

  const reorderFolder = async (path, direction) => {
    try {
      await mutateFolders({ type: 'reorder', path, direction });
    } catch (err) {
      notify?.(err.message || 'Could not reorder', { dialog: true });
    }
  };

  const copyFolder = async (path, parent) => {
    const isCategory = isContentCategory(path, folderMeta);
    const label = isCategory ? 'category' : 'folder';
    const ok = await confirm(
      `Duplicate ${label} “${path}”? This copies the folder structure only — assets stay where they are.`,
      {
        title: isCategory ? 'Duplicate Category' : 'Duplicate Folder',
        confirmLabel: 'Duplicate',
      },
    );
    if (!ok) return;
    try {
      const result = await mutateFolders({
        type: 'copy',
        path,
        parent: parent === undefined ? folderParentOf(path) : parent,
      });
      if (result?.path) selectFolder(result.path);
      notify?.(
        isCategory
          ? `Copied category structure to ${result.path}`
          : `Copied folder structure to ${result.path}`,
        { dialog: false },
      );
    } catch (err) {
      notify?.(err.message || 'Could not copy', { dialog: true });
    }
  };

  // Asset Viewer tile dropped on a folder row: same `move-asset` op as the tile's right-click
  // "Move To Folder", so the file moves on disk and level / built-in refusals still apply.
  const handleAssetDrop = async (dataTransfer, targetPath) => {
    if (!canDropAssetsIntoFolder(targetPath, folderMeta)) return;
    const ids = assetIdsFromDrop(dataTransfer, selectedAssetIds);
    const { toMove, alreadyThere } = planAssetFolderMove(ids, targetPath, assets);
    if (!toMove.length) {
      if (alreadyThere) notify?.(`Already in ${targetPath}`, { dialog: false });
      return;
    }
    let moved = 0;
    const failures = [];
    for (const item of toMove) {
      try {
        await mutateFolders({ type: 'move-asset', assetId: item.id, folder: targetPath });
        moved += 1;
      } catch (err) {
        failures.push(`${item.name}: ${err.message || 'could not move'}`);
      }
    }
    if (moved) {
      notify?.(
        moved > 1 ? `Moved ${moved} assets to ${targetPath}` : `Moved ${toMove[0].name} to ${targetPath}`,
        { dialog: false },
      );
    }
    if (failures.length) {
      notify?.(
        `${failures.length} asset${failures.length === 1 ? '' : 's'} not moved. ${failures[0]}`,
        { dialog: true },
      );
    }
  };

  const handleDrop = async (dragPath, targetPath, edge = LIST_DROP_INTO) => {
    if (!dragPath || !targetPath || dragPath === targetPath) return;
    const dragBuiltin = isBuiltinContentFolder(dragPath);
    const dragCategory = isContentCategory(dragPath, folderMeta);

    // Categories (and builtins): rearrange among top-level siblings only.
    if (dragCategory || (dragBuiltin && edge !== LIST_DROP_INTO)) {
      if (folderParentOf(targetPath) != null) {
        notify?.(
          dragCategory
            ? 'Categories stay at the top level. Drop on a top-level insert line to reorder.'
            : 'Built-in folders can only be rearranged at the top level.',
          { dialog: true },
        );
        return;
      }
      if (edge === LIST_DROP_INTO) {
        notify?.('Built-in folders cannot be nested under another folder.', { dialog: true });
        return;
      }
      try {
        await mutateFolders({
          type: 'reorder',
          path: dragPath,
          ...(edge === LIST_DROP_BEFORE ? { before: targetPath } : { after: targetPath }),
        });
        notify?.(`Moved ${dragPath}`, { dialog: false });
      } catch (err) {
        notify?.(err.message || 'Could not reorder', { dialog: true });
      }
      return;
    }

    if (dragBuiltin) {
      notify?.('Built-in folders cannot be nested under another folder.', { dialog: true });
      return;
    }

    if (edge === LIST_DROP_INTO) {
      if (targetPath === folderParentOf(dragPath)) {
        notify?.(`${folderNameOf(dragPath)} is already in ${targetPath}`, { dialog: false });
        return;
      }
      await moveFolder(dragPath, targetPath);
      return;
    }

    // Insert line: move beside the target under the target's parent.
    const parent = folderParentOf(targetPath);
    const name = folderNameOf(dragPath);
    const nextPath = parent ? `${parent}/${name}` : name;
    // Same parent = reorder only (no path change, nothing moves on disk): no prompt.
    if (folderParentOf(dragPath) !== parent && !(await confirmFolderMove(dragPath, parent))) return;
    try {
      if (folderParentOf(dragPath) === parent) {
        await mutateFolders({
          type: 'reorder',
          path: dragPath,
          ...(edge === LIST_DROP_BEFORE ? { before: targetPath } : { after: targetPath }),
        });
      } else {
        const result = await mutateFolders({
          type: 'move',
          path: dragPath,
          parent,
          ...(edge === LIST_DROP_BEFORE ? { before: targetPath } : { after: targetPath }),
        });
        if (primaryFolder === dragPath || primaryFolder.startsWith(`${dragPath}/`)) {
          const moved = result?.path || nextPath;
          const suffix = primaryFolder === dragPath ? '' : primaryFolder.slice(dragPath.length);
          selectFolder(`${moved}${suffix}`);
        }
      }
      notify?.(
        edge === LIST_DROP_BEFORE ? `Moved before ${targetPath}` : `Moved after ${targetPath}`,
        { dialog: false },
      );
    } catch (err) {
      notify?.(err.message || 'Could not move folder', { dialog: true });
    }
  };

  const recolorFolderIcon = async (path) => {
    const current = getFolderIconColor(path, folderMeta) || '#8490a4';
    const color = await pickColor('Pick an icon color. Most-used colors are remembered.', {
      title: 'Icon Color',
      initialValue: current,
      allowClear: true,
    });
    if (color == null) return;
    const next = color === '' ? null : normalizeIconColor(color);
    try {
      await mutateFolders({ type: 'set-icon-color', path, iconColor: next });
      notify?.(next ? `Icon color ${next}` : 'Icon color cleared', { dialog: false });
    } catch (err) {
      notify?.(err.message || 'Could not set icon color', { dialog: true });
    }
  };

  const openFolderMenu = (event, path) => {
    if (!selectedFolderSet.has(path)) selectFolder(path);
    const parent = folderParentOf(path);
    const siblings = folders.filter((f) => folderParentOf(f) === parent);
    const sibIdx = siblings.indexOf(path);
    const builtin = isBuiltinContentFolder(path);
    const category = isContentCategory(path, folderMeta);
    const assetCount = countAssetsInFolder(assets, path, { recursive: true });

    const nestTargets = folders.filter((f) => {
      if (f === path) return false;
      if (f === parent) return false;
      if (f.startsWith(`${path}/`)) return false;
      return true;
    });

    const copyTargets = category
      ? []
      : nestTargets;

    openFromEvent(event, [
      {
        id: 'open',
        label: category ? 'Open Category' : 'Open Folder',
        onSelect: () => selectFolder(path),
      },
      {
        id: 'new-sub',
        label: 'New Subfolder…',
        onSelect: () => { void createFolder(path); },
      },
      { id: 'sep1', separator: true },
      {
        id: 'duplicate',
        label: 'Duplicate',
        disabled: builtin,
        onSelect: () => { void copyFolder(path, parent); },
      },
      {
        id: 'copy-to',
        label: 'Copy To',
        disabled: builtin || (category ? false : copyTargets.length === 0 && parent == null),
        submenu: category
          ? [
            {
              id: 'copy-root',
              label: '(Top level)',
              onSelect: () => { void copyFolder(path, null); },
            },
          ]
          : [
            {
              id: 'copy-root',
              label: '(Top level)',
              disabled: parent == null,
              onSelect: () => { void copyFolder(path, null); },
            },
            ...copyTargets.map((target) => ({
              id: `copy-${target}`,
              label: isContentCategory(target, folderMeta) ? `${target} (category)` : target,
              onSelect: () => { void copyFolder(path, target); },
            })),
          ],
      },
      {
        id: 'rename',
        label: 'Rename…',
        disabled: builtin,
        onSelect: () => { void renameFolder(path); },
      },
      {
        id: 'icon-color',
        label: 'Icon Color…',
        onSelect: () => { void recolorFolderIcon(path); },
      },
      {
        id: 'delete',
        label: 'Delete…',
        disabled: builtin || assetCount > 0,
        danger: true,
        onSelect: () => { void deleteFolder(path); },
      },
      { id: 'sep2', separator: true },
      {
        id: 'move-up',
        label: 'Move Up',
        disabled: sibIdx <= 0,
        onSelect: () => { void reorderFolder(path, 'up'); },
      },
      {
        id: 'move-down',
        label: 'Move Down',
        disabled: sibIdx < 0 || sibIdx >= siblings.length - 1,
        onSelect: () => { void reorderFolder(path, 'down'); },
      },
      {
        id: 'move-top',
        label: 'Move to Top',
        disabled: sibIdx <= 0,
        onSelect: () => {
          const first = siblings[0];
          if (!first || first === path) return;
          void mutateFolders({ type: 'reorder', path, before: first })
            .then(() => notify?.(`Moved ${path} to top`, { dialog: false }))
            .catch((err) => notify?.(err.message || 'Could not reorder', { dialog: true }));
        },
      },
      {
        id: 'move-bottom',
        label: 'Move to Bottom',
        disabled: sibIdx < 0 || sibIdx >= siblings.length - 1,
        onSelect: () => {
          const last = siblings[siblings.length - 1];
          if (!last || last === path) return;
          void mutateFolders({ type: 'reorder', path, after: last })
            .then(() => notify?.(`Moved ${path} to bottom`, { dialog: false }))
            .catch((err) => notify?.(err.message || 'Could not reorder', { dialog: true }));
        },
      },
      ...(category
        ? []
        : [{
          id: 'move-to',
          label: 'Move To',
          disabled: builtin || nestTargets.length === 0,
          submenu: [
            {
              id: 'move-root',
              label: '(Top level)',
              disabled: parent == null,
              onSelect: () => { void moveFolder(path, null); },
            },
            ...nestTargets.map((target) => ({
              id: `move-${target}`,
              label: isContentCategory(target, folderMeta) ? `${target} (category)` : target,
              onSelect: () => { void moveFolder(path, target); },
            })),
          ],
        }]),
    ]);
  };

  const openBackgroundMenu = (event) => {
    openFromEvent(event, [
      {
        id: 'new-root',
        label: 'New Folder…',
        onSelect: () => { void createFolder(null); },
      },
      {
        id: 'new-category',
        label: 'Add Category…',
        onSelect: () => { void createCategory(); },
      },
    ]);
  };

  return (
    <section className={`bb-panel-chrome bb-content bb-content--nav${docked ? ' bb-panel-chrome--docked' : ''}`}>
      <div className="bb-panel-chrome__head">
        {!docked && <span className="bb-panel-chrome__title">Content Browser</span>}
        <span className="bb-content__nav-hint">Folders</span>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          title="New Folder"
          onClick={() => { void createFolder(primaryFolder || null); }}
          {...helpProps('content.folder.new')}
        >
          New
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          title="Add Category"
          onClick={() => { void createCategory(); }}
          {...helpProps('content.folder.category')}
        >
          Category
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          title={allCollapsed ? 'Expand root folders' : 'Collapse all folders'}
          onClick={allCollapsed ? expandAllFolders : collapseAllFolders}
          {...helpProps('content.folder.collapseAll')}
        >
          {allCollapsed ? 'Expand All' : 'Collapse All'}
        </button>
        {headActions}
      </div>

      <div className="bb-panel-search-bar">
        <PanelSearch
          value={folderQuery}
          onChange={setFolderQuery}
          placeholder="Search folders"
          ariaLabel="Search folders"
          helpId="content.folderSearch"
        />
      </div>

      <div
        className="bb-content__body bb-content__body--nav"
        onContextMenu={openBackgroundMenu}
      >
        <div className="bb-content__path">Content</div>
        <ul className="bb-content-folder-list">
          {shownTree.map((node) => (
            <FolderNode
              key={node.path}
              node={node}
              depth={0}
              primaryFolder={primaryFolder}
              selectedFolderSet={selectedFolderSet}
              collapsed={shownCollapsed}
              dropTarget={dropTarget}
              draggingPath={draggingPath}
              folderMeta={folderMeta}
              folderCounts={folderCounts}
              onSelect={selectFolder}
              onToggle={toggleCollapse}
              onMenu={openFolderMenu}
              onDropTarget={updateDropTarget}
              onDraggingPath={setDraggingPath}
              onDropFolder={(dragPath, targetPath, edge) => { void handleDrop(dragPath, targetPath, edge); }}
              onDropAssets={(dataTransfer, targetPath) => { void handleAssetDrop(dataTransfer, targetPath); }}
            />
          ))}
        </ul>
      </div>
    </section>
  );
}

function FolderNode({
  node,
  depth,
  primaryFolder,
  selectedFolderSet,
  collapsed,
  dropTarget,
  draggingPath,
  folderMeta,
  folderCounts,
  onSelect,
  onToggle,
  onMenu,
  onDropTarget,
  onDraggingPath,
  onDropFolder,
  onDropAssets,
}) {
  const hasKids = node.children?.length > 0;
  const isCollapsed = collapsed.has(node.path);
  const count = folderCounts?.get(node.path) ?? 0;
  const isSelected = selectedFolderSet?.has(node.path) || primaryFolder === node.path;
  const dropEdge = dropTarget?.path === node.path ? dropTarget.edge : null;
  const category = node.kind === FOLDER_KIND_CATEGORY;
  const iconColor = getFolderIconColor(node.path, folderMeta);
  // Built-ins and categories may drag to rearrange; nesting is blocked in handleDrop.
  const canDrag = true;
  const draggingCategory = draggingPath
    ? isContentCategory(draggingPath, folderMeta)
    : false;
  const draggingBuiltin = draggingPath
    ? isBuiltinContentFolder(draggingPath)
    : false;
  const allowInto = !draggingCategory && !draggingBuiltin;

  return (
    <>
      <li>
        <div
          className={`bb-content-folder-row bb-list-drop-line${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}${category ? ' bb-content-folder-row--category' : ''}`}
          style={{ paddingLeft: 4 + depth * 12 }}
          onContextMenu={(e) => onMenu(e, node.path)}
          onDragOver={(e) => {
            // Asset Viewer tile: the whole row is a "move into this folder" target.
            if (dataTransferHasAssetDrag(e.dataTransfer)) {
              if (!canDropAssetsIntoFolder(node.path, folderMeta)) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'move';
              if (dropTarget?.path !== node.path || dropTarget.edge !== LIST_DROP_INTO) {
                onDropTarget?.({ path: node.path, edge: LIST_DROP_INTO });
              }
              return;
            }
            if (!dataTransferHasType(e.dataTransfer, [FOLDER_DRAG])) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            // Prefer nest-into over sibling reorder on short folder rows.
            const edge = getListDropEdge(e.clientY, e.currentTarget, {
              allowInto,
              edgeRatio: allowInto ? CONTENT_BROWSER_NEST_EDGE_RATIO : undefined,
            });
            onDropTarget?.({ path: node.path, edge });
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget)) return;
            if (dropTarget?.path === node.path) onDropTarget?.(null);
          }}
          onDrop={(e) => {
            if (dataTransferHasAssetDrag(e.dataTransfer)) {
              if (!canDropAssetsIntoFolder(node.path, folderMeta)) return;
              e.preventDefault();
              e.stopPropagation();
              onDropTarget?.(null);
              onDropAssets?.(e.dataTransfer, node.path);
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            const edge = dropTarget?.path === node.path
              ? dropTarget.edge
              : getListDropEdge(e.clientY, e.currentTarget, {
                allowInto,
                edgeRatio: allowInto ? CONTENT_BROWSER_NEST_EDGE_RATIO : undefined,
              });
            onDropTarget?.(null);
            onDraggingPath?.(null);
            const dragPath = normalizeFolderPath(e.dataTransfer.getData(FOLDER_DRAG));
            if (!dragPath || dragPath === node.path) return;
            onDropFolder?.(dragPath, node.path, edge);
          }}
        >
          <button
            type="button"
            className={`bb-outliner-twist${category ? ' bb-content-category-twist' : ''}`}
            disabled={!hasKids}
            aria-label={isCollapsed ? 'Expand' : 'Collapse'}
            onClick={() => onToggle(node.path)}
          >
            {hasKids ? (isCollapsed ? '▸' : '▾') : '·'}
          </button>
          <button
            type="button"
            className={
              category
                ? `bb-content-category${isSelected ? ' is-selected' : ''}${isCollapsed ? ' is-collapsed' : ''}`
                : `bb-content-folder${isSelected ? ' is-selected' : ''}`
            }
            draggable={canDrag}
            onDragStart={(e) => {
              if (!canDrag) {
                e.preventDefault();
                return;
              }
              e.dataTransfer.setData(FOLDER_DRAG, node.path);
              e.dataTransfer.effectAllowed = 'move';
              onDraggingPath?.(node.path);
            }}
            onDragEnd={() => {
              onDropTarget?.(null);
              onDraggingPath?.(null);
            }}
            onClick={(e) => {
              const mods = listSelectModifiers(e);
              const multi = mods.shift || mods.ctrl || mods.alt;
              onSelect(node.path, e);
              // Collapse only on plain click — modifiers are for multi-select.
              if (!multi && hasKids) onToggle(node.path);
            }}
            onContextMenu={(e) => onMenu(e, node.path)}
            {...tutorialProps(category ? 'content.folder.category' : 'content.folder')}
          >
            <span
              className="bb-list-icon"
              style={iconColor ? { color: iconColor } : undefined}
            >
              {category ? <IconCategory /> : <IconFolder />}
            </span>
            <span className={category ? 'bb-content-category__name' : 'bb-content-folder__name'}>
              {node.name}
            </span>
            {!category && <span className="bb-content-folder__count">{count}</span>}
          </button>
        </div>
      </li>
      {!isCollapsed && (node.children || []).map((child) => (
        <FolderNode
          key={child.path}
          node={child}
          depth={depth + 1}
          primaryFolder={primaryFolder}
          selectedFolderSet={selectedFolderSet}
          collapsed={collapsed}
          dropTarget={dropTarget}
          draggingPath={draggingPath}
          folderMeta={folderMeta}
          folderCounts={folderCounts}
          onSelect={onSelect}
          onToggle={onToggle}
          onMenu={onMenu}
          onDropTarget={onDropTarget}
          onDraggingPath={onDraggingPath}
          onDropFolder={onDropFolder}
          onDropAssets={onDropAssets}
        />
      ))}
    </>
  );
}
