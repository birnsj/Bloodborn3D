import { useCallback, useMemo, useState } from 'react';
import { IconCategory, IconFolder, IconSearch } from '../../ui/icons.jsx';
import { usePersistedCollapseSet } from '../../ui/usePersistedCollapseSet.js';
import { normalizeIconColor } from '../../core/iconColor.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  LIST_DROP_AFTER,
  LIST_DROP_INTO,
  clearListDropTargetOnLeave,
  getListDropEdge,
  listDropEdgeClass,
} from '../dnd/listDropEdge.js';
import { flattenLibraryFolderNodes } from '../../assets/libraryFolderGroups.js';
import {
  buildMaterialLibraryDisplay,
  deleteMaterialCategory,
  insertMaterialCategory,
  placeInMaterialLibraryOrder,
  renameMaterialCategory,
  setMaterialCategoryIconColor,
} from '../../assets/materialLibraryLayout.js';

const MATERIAL_LIB_DRAG = 'application/x-bloodbound-material-library';
const MATERIAL_LIB_CATEGORY_DRAG = 'application/x-bloodbound-material-library-category';

/**
 * Materials workspace left pane — searchable material list with Outliner-style categories.
 */
export function MaterialLibraryPane({
  materials,
  selectedMaterialId,
  onSelectMaterial,
  onCreate,
  onDuplicate,
  confirmDiscardDraft,
  libraryQuery,
  setLibraryQuery,
}) {
  const {
    materialLibrary,
    setMaterialLibraryLayout,
    duplicateMaterial,
    selectAsset,
    notify,
    setStatus,
  } = useAssetBrowser();
  const { prompt, confirm, pickColor } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet('materialLibrary');
  const [dropTarget, setDropTarget] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const { layout, nodes: groupedNodes } = useMemo(
    () => buildMaterialLibraryDisplay(materialLibrary, materials),
    [materialLibrary, materials],
  );

  const nodes = useMemo(
    () => (showAll ? flattenLibraryFolderNodes(groupedNodes, 'material') : groupedNodes),
    [groupedNodes, showAll],
  );

  const persist = useCallback(async (next) => {
    try {
      await setMaterialLibraryLayout(next);
    } catch (err) {
      notify?.(err.message || 'Could not update material library');
    }
  }, [setMaterialLibraryLayout, notify]);

  const addCategory = useCallback(async () => {
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: 'New Category',
    });
    if (name == null) return;
    const { layout: next } = insertMaterialCategory(layout, {
      name: String(name).trim() || 'New Category',
    });
    await persist(next);
    setStatus?.(`Added category “${String(name).trim() || 'New Category'}”`);
  }, [layout, persist, prompt, setStatus]);

  const collapseAll = useCallback(() => {
    const next = new Set();
    for (const node of nodes) {
      if ((node.kind === 'category' || node.kind === 'folder') && node.children.length) {
        next.add(node.id);
      }
    }
    setCollapsed(next);
    setAllCollapsed(true);
  }, [nodes, setCollapsed, setAllCollapsed]);

  const expandAll = useCallback(() => {
    setCollapsed(new Set());
    setAllCollapsed(false);
  }, [setCollapsed, setAllCollapsed]);

  const toggleCategory = useCallback((id) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [setCollapsed]);

  const openCategoryMenu = useCallback((event, category) => {
    openFromEvent(event, [
      {
        id: 'rename',
        label: 'Rename…',
        onSelect: async () => {
          const name = await prompt('Category name', {
            title: 'Rename Category',
            initialValue: category.name,
          });
          if (name == null || name === category.name) return;
          await persist(renameMaterialCategory(layout, category.id, name));
        },
      },
      {
        id: 'color',
        label: 'Icon Color…',
        onSelect: async () => {
          const current = normalizeIconColor(category.iconColor) || '#8490a4';
          const color = await pickColor('Pick an icon color. Most-used colors are remembered.', {
            title: 'Category Icon Color',
            initialValue: current,
            allowClear: true,
          });
          if (color == null) return;
          const next = color === '' ? null : normalizeIconColor(color);
          await persist(setMaterialCategoryIconColor(layout, category.id, next));
        },
      },
      { id: 'sep', separator: true },
      {
        id: 'delete',
        label: 'Delete Category',
        onSelect: async () => {
          const ok = await confirm(
            `Delete category “${category.name}”? Materials in the section stay in the library.`,
            { title: 'Delete Category', confirmLabel: 'Delete', tone: 'warning' },
          );
          if (!ok) return;
          await persist(deleteMaterialCategory(layout, category.id));
        },
      },
    ]);
  }, [confirm, layout, openFromEvent, persist, pickColor, prompt]);

  const placeIds = useCallback(async (movingIds, targetId, edge) => {
    if (!movingIds?.length || !targetId) return;
    await persist(placeInMaterialLibraryOrder(layout, movingIds, { targetId, edge }));
  }, [layout, persist]);

  const onDragStartMaterial = (event, assetId) => {
    event.dataTransfer.setData(MATERIAL_LIB_DRAG, assetId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDragStartCategory = (event, categoryId) => {
    event.dataTransfer.setData(MATERIAL_LIB_CATEGORY_DRAG, categoryId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDragOverRow = (event, id, allowInto = false) => {
    const types = event.dataTransfer?.types || [];
    const has = [...types].some((t) => (
      t === MATERIAL_LIB_DRAG || t === MATERIAL_LIB_CATEGORY_DRAG
    ));
    if (!has) return;
    event.preventDefault();
    const edge = getListDropEdge(event.clientY, event.currentTarget, { allowInto });
    setDropTarget({ id, edge });
  };

  const onDropRow = async (event, targetId, allowInto = false) => {
    event.preventDefault();
    const edge = dropTarget?.id === targetId
      ? dropTarget.edge
      : getListDropEdge(event.clientY, event.currentTarget, { allowInto });
    setDropTarget(null);
    const catId = event.dataTransfer.getData(MATERIAL_LIB_CATEGORY_DRAG);
    const matId = event.dataTransfer.getData(MATERIAL_LIB_DRAG);
    if (catId) {
      if (catId === targetId) return;
      await placeIds([catId], targetId, edge === LIST_DROP_INTO ? LIST_DROP_AFTER : edge);
      return;
    }
    if (matId) {
      await placeIds([matId], targetId, edge);
    }
  };

  const renderMaterialTile = (asset) => {
    const active = asset.id === selectedMaterialId;
    const dropEdge = dropTarget?.id === asset.id ? dropTarget.edge : null;
    return (
      <button
        key={asset.id}
        type="button"
        role="listitem"
        draggable
        className={`bb-materials-workspace__tile bb-list-drop-line${active ? ' is-active' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
        onClick={() => { void onSelectMaterial(asset.id); }}
        onDragStart={(e) => onDragStartMaterial(e, asset.id)}
        onDragOver={(e) => onDragOverRow(e, asset.id, false)}
        onDragLeave={(e) => clearListDropTargetOnLeave(e, setDropTarget)}
        onDrop={(e) => { void onDropRow(e, asset.id, false); }}
        {...helpProps('materials.library.item')}
        onContextMenu={(event) => {
          openFromEvent(event, [
            {
              id: 'open',
              label: 'Open',
              onSelect: () => { void onSelectMaterial(asset.id); },
            },
            {
              id: 'duplicate',
              label: 'Duplicate',
              onSelect: async () => {
                if (!(await confirmDiscardDraft('Duplicate this material'))) return;
                try {
                  setStatus('Duplicating material…');
                  const result = await duplicateMaterial(asset.id);
                  selectAsset(result.asset.id);
                } catch (err) {
                  notify(err.message || 'Duplicate failed');
                }
              },
            },
            ...(nodes.filter((n) => n.kind === 'category').length
              ? [
                  { id: 'sep-move', separator: true },
                  ...nodes.filter((n) => n.kind === 'category').map((cat) => ({
                    id: `move-${cat.id}`,
                    label: `Move to “${cat.name}”`,
                    onSelect: () => {
                      void placeIds([asset.id], cat.id, LIST_DROP_INTO);
                    },
                  })),
                ]
              : []),
          ]);
        }}
      >
        <AssetThumbnail asset={asset} size={40} />
        <span className="bb-materials-workspace__tile-meta">
          <span className="bb-materials-workspace__tile-name">{asset.name}</span>
          <span className="bb-muted">{asset.id}</span>
        </span>
      </button>
    );
  };

  return (
    <aside className="bb-materials-workspace__library bb-panel-chrome">
      <div className="bb-panel-chrome__head">
        <span className="bb-panel-chrome__title">Material Library</span>
        <div className="bb-field-row" style={{ gap: 6 }}>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => { void addCategory(); }}
            title="Add category section header"
            {...helpProps('materials.library.category')}
          >
            Category
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={allCollapsed ? expandAll : collapseAll}
            title={allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
            {...helpProps('materials.library.collapseAll')}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
          <button
            type="button"
            className={`bb-btn bb-btn--ghost${showAll ? ' bb-btn--active' : ''}`}
            onClick={() => setShowAll((v) => !v)}
            title={showAll ? 'Show folder sections' : 'Hide folder sections; list all materials (categories stay)'}
            aria-pressed={showAll}
            {...helpProps('materials.library.showAll')}
          >
            Show All
          </button>
        </div>
      </div>
      <div className="bb-materials-workspace__library-toolbar">
        <div className="bb-search">
          <span className="bb-search__icon"><IconSearch /></span>
          <input
            className="bb-input bb-input--search"
            placeholder="Search materials"
            value={libraryQuery}
            onChange={(e) => setLibraryQuery(e.target.value)}
            aria-label="Search materials"
          />
        </div>
        <div className="bb-field-row" style={{ gap: 6 }}>
          <button
            type="button"
            className="bb-btn"
            onClick={onCreate}
            {...helpProps('materials.library.new')}
          >
            New
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={!selectedMaterialId}
            onClick={onDuplicate}
            {...helpProps(
              'materials.library.duplicate',
              selectedMaterialId ? null : 'Select a material first.',
            )}
          >
            Duplicate
          </button>
        </div>
      </div>
      <div className="bb-materials-workspace__list" role="list">
        {materials.length === 0 && nodes.every((n) => n.kind !== 'category' && n.kind !== 'folder') ? (
          <p className="bb-muted" style={{ padding: 12 }}>No materials found.</p>
        ) : null}
        {nodes.map((node) => {
          if (node.kind === 'material') {
            return renderMaterialTile(node.asset);
          }
          if (node.kind !== 'category' && node.kind !== 'folder') return null;
          const searching = Boolean(libraryQuery.trim());
          if (searching && node.children.length === 0) return null;
          const isCollapsed = collapsed.has(node.id) && !searching;
          const isFolder = node.kind === 'folder';
          const dropEdge = !isFolder && dropTarget?.id === node.id ? dropTarget.edge : null;
          const iconStyle = node.iconColor
            ? { color: node.iconColor }
            : undefined;
          return (
            <div key={node.id} className="bb-materials-workspace__category-block">
              <div
                role="listitem"
                draggable={!isFolder}
                className={`bb-materials-workspace__category${isFolder ? ' bb-materials-workspace__category--folder' : ''} bb-list-drop-line${isCollapsed ? ' is-collapsed' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
                onDragStart={isFolder ? undefined : (e) => onDragStartCategory(e, node.id)}
                onDragOver={isFolder ? undefined : (e) => onDragOverRow(e, node.id, true)}
                onDragLeave={isFolder
                  ? undefined
                  : (e) => clearListDropTargetOnLeave(e, setDropTarget)}
                onDrop={isFolder ? undefined : (e) => { void onDropRow(e, node.id, true); }}
                onContextMenu={isFolder ? undefined : (e) => openCategoryMenu(e, node)}
                {...helpProps(isFolder ? 'materials.library.folder' : 'materials.library.category')}
              >
                <button
                  type="button"
                  className="bb-outliner-twist bb-content-category-twist"
                  aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
                  onClick={() => toggleCategory(node.id)}
                >
                  {node.children.length ? (isCollapsed ? '▸' : '▾') : '·'}
                </button>
                <span className="bb-materials-workspace__category-icon" style={isFolder ? undefined : iconStyle}>
                  {isFolder ? <IconFolder /> : <IconCategory />}
                </span>
                <button
                  type="button"
                  className="bb-materials-workspace__category-name"
                  onClick={() => toggleCategory(node.id)}
                >
                  {node.name}
                </button>
                <span className="bb-materials-workspace__section-kind" aria-hidden>
                  {isFolder ? 'Folder' : 'Category'}
                </span>
                <span className="bb-muted">{node.children.length}</span>
              </div>
              {!isCollapsed && node.children.map((asset) => (
                <div key={asset.id} className="bb-materials-workspace__category-child">
                  {renderMaterialTile(asset)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
