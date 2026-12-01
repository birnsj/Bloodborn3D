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
import { TEXTURE_LIBRARY_DRAG_MIME } from '../../assets/assetCatalog.js';
import { flattenLibraryFolderNodes } from '../../assets/libraryFolderGroups.js';
import {
  buildTextureLibraryDisplay,
  deleteTextureCategory,
  insertTextureCategory,
  placeInTextureLibraryOrder,
  renameTextureCategory,
  setTextureCategoryIconColor,
} from '../../assets/textureLibraryLayout.js';

const TEXTURE_LIB_DRAG = TEXTURE_LIBRARY_DRAG_MIME;
const TEXTURE_LIB_CATEGORY_DRAG = 'application/x-bloodbound-texture-library-category';

/**
 * Materials workspace texture pane — searchable texture list with Outliner-style categories.
 * Selection is local (does not change the active material asset).
 * Double-click / RMB can assign the texture as Base Color on the open draft.
 */
export function TextureLibraryPane({
  textures,
  selectedTextureId,
  onSelectTexture,
  onAssignBaseColor,
  libraryQuery,
  setLibraryQuery,
}) {
  const {
    textureLibrary,
    setTextureLibraryLayout,
    beginAssetDrag,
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
  } = usePersistedCollapseSet('textureLibrary');
  const [dropTarget, setDropTarget] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const { layout, nodes: groupedNodes } = useMemo(
    () => buildTextureLibraryDisplay(textureLibrary, textures),
    [textureLibrary, textures],
  );

  const nodes = useMemo(
    () => (showAll ? flattenLibraryFolderNodes(groupedNodes, 'texture') : groupedNodes),
    [groupedNodes, showAll],
  );

  const persist = useCallback(async (next) => {
    try {
      await setTextureLibraryLayout(next);
    } catch (err) {
      notify?.(err.message || 'Could not update texture library');
    }
  }, [setTextureLibraryLayout, notify]);

  const addCategory = useCallback(async () => {
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: 'New Category',
    });
    if (name == null) return;
    const { layout: next } = insertTextureCategory(layout, {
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
          await persist(renameTextureCategory(layout, category.id, name));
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
          await persist(setTextureCategoryIconColor(layout, category.id, next));
        },
      },
      { id: 'sep', separator: true },
      {
        id: 'delete',
        label: 'Delete Category',
        onSelect: async () => {
          const ok = await confirm(
            `Delete category “${category.name}”? Textures in the section stay in the library.`,
            { title: 'Delete Category', confirmLabel: 'Delete', tone: 'warning' },
          );
          if (!ok) return;
          await persist(deleteTextureCategory(layout, category.id));
        },
      },
    ]);
  }, [confirm, layout, openFromEvent, persist, pickColor, prompt]);

  const placeIds = useCallback(async (movingIds, targetId, edge) => {
    if (!movingIds?.length || !targetId) return;
    await persist(placeInTextureLibraryOrder(layout, movingIds, { targetId, edge }));
  }, [layout, persist]);

  const onDragStartTexture = (event, asset) => {
    beginAssetDrag?.(event, asset);
    event.dataTransfer.setData(TEXTURE_LIB_DRAG, asset.id);
    event.dataTransfer.effectAllowed = 'copyMove';
  };

  const onDragStartCategory = (event, categoryId) => {
    event.dataTransfer.setData(TEXTURE_LIB_CATEGORY_DRAG, categoryId);
    event.dataTransfer.effectAllowed = 'move';
  };

  const onDragOverRow = (event, id, allowInto = false) => {
    const types = event.dataTransfer?.types || [];
    const has = [...types].some((t) => (
      t === TEXTURE_LIB_DRAG || t === TEXTURE_LIB_CATEGORY_DRAG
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
    const catId = event.dataTransfer.getData(TEXTURE_LIB_CATEGORY_DRAG);
    const texId = event.dataTransfer.getData(TEXTURE_LIB_DRAG);
    if (catId) {
      if (catId === targetId) return;
      await placeIds([catId], targetId, edge === LIST_DROP_INTO ? LIST_DROP_AFTER : edge);
      return;
    }
    if (texId) {
      await placeIds([texId], targetId, edge);
    }
  };

  const renderTextureTile = (asset) => {
    const active = asset.id === selectedTextureId;
    const dropEdge = dropTarget?.id === asset.id ? dropTarget.edge : null;
    return (
      <button
        key={asset.id}
        type="button"
        role="listitem"
        draggable
        className={`bb-materials-workspace__tile bb-list-drop-line${active ? ' is-active' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
        onClick={() => onSelectTexture?.(asset.id)}
        onDoubleClick={() => {
          onSelectTexture?.(asset.id);
          onAssignBaseColor?.(asset.id);
        }}
        title={onAssignBaseColor
          ? 'Double-click to assign as Base Color on the open material'
          : undefined}
        onDragStart={(e) => onDragStartTexture(e, asset)}
        onDragOver={(e) => onDragOverRow(e, asset.id, false)}
        onDragLeave={(e) => clearListDropTargetOnLeave(e, setDropTarget)}
        onDrop={(e) => { void onDropRow(e, asset.id, false); }}
        {...helpProps('materials.textureLibrary.item')}
        onContextMenu={(event) => {
          openFromEvent(event, [
            {
              id: 'select',
              label: 'Select',
              onSelect: () => onSelectTexture?.(asset.id),
            },
            onAssignBaseColor
              ? {
                  id: 'assign-base',
                  label: 'Assign as Base Color',
                  onSelect: () => {
                    onSelectTexture?.(asset.id);
                    onAssignBaseColor(asset.id);
                  },
                }
              : null,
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
          ].filter(Boolean));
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
    <aside className="bb-materials-workspace__library bb-materials-workspace__texture-library bb-panel-chrome">
      <div className="bb-panel-chrome__head">
        <span className="bb-panel-chrome__title">Texture Library</span>
        <div className="bb-field-row" style={{ gap: 6 }}>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => { void addCategory(); }}
            title="Add category section header"
            {...helpProps('materials.textureLibrary.category')}
          >
            Category
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={allCollapsed ? expandAll : collapseAll}
            title={allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
            {...helpProps('materials.textureLibrary.collapseAll')}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
          <button
            type="button"
            className={`bb-btn bb-btn--ghost${showAll ? ' bb-btn--active' : ''}`}
            onClick={() => setShowAll((v) => !v)}
            title={showAll ? 'Show folder sections' : 'Hide folder sections; list all textures (categories stay)'}
            aria-pressed={showAll}
            {...helpProps('materials.textureLibrary.showAll')}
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
            placeholder="Search textures"
            value={libraryQuery}
            onChange={(e) => setLibraryQuery(e.target.value)}
            aria-label="Search textures"
          />
        </div>
      </div>
      <div className="bb-materials-workspace__list" role="list">
        {textures.length === 0 && nodes.every((n) => n.kind !== 'category' && n.kind !== 'folder') ? (
          <p className="bb-muted" style={{ padding: 12 }}>No textures found.</p>
        ) : null}
        {nodes.map((node) => {
          if (node.kind === 'texture') {
            return renderTextureTile(node.asset);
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
                {...helpProps(isFolder ? 'materials.textureLibrary.folder' : 'materials.textureLibrary.category')}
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
                  {renderTextureTile(asset)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
