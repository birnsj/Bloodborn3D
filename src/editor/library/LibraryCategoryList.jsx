import { useCallback, useMemo, useState } from 'react';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { filterLibraryItems } from './libraryListSearch.js';
import { IconCategory } from '../../ui/icons.jsx';
import { usePersistedCollapseSet } from '../../ui/usePersistedCollapseSet.js';
import { normalizeIconColor } from '../../core/iconColor.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  buildItemLibraryDisplay,
  deleteItemCategory,
  insertItemCategory,
  placeInItemLibraryOrder,
  renameItemCategory,
  setItemCategoryIconColor,
} from '../../assets/itemLibraryLayout.js';

/**
 * Materials-style category list for Characters / Animation left panes.
 */
export function LibraryCategoryList({
  title = 'Library',
  items = [],
  selectedId = null,
  onSelect,
  library = null,
  onLibraryChange,
  categoryPrefix = 'cat',
  emptyMessage = 'No items yet.',
  /** Explicit help ids (hoverHelp test requires literal helpProps strings). */
  helpLibrary = null,
  helpCategory = null,
  helpCollapseAll = null,
  headerActions = null,
  renderMeta = null,
  error = null,
  /** Item actions for RMB (Select is always offered). */
  onRenameItem = null,
  onDeleteItem = null,
  /** Pane background RMB */
  onNewItem = null,
  newItemLabel = 'New…',
  onRefresh = null,
  selectLabel = 'Select',
  /** localStorage key so collapse survives workspace / tab switches. */
  collapseStorageKey = 'library',
}) {
  const { prompt, confirm, pickColor } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet(collapseStorageKey);
  const [query, setQuery] = useState('');
  const visibleItems = useMemo(
    () => filterLibraryItems(library, items, query),
    [library, items, query],
  );

  const { layout } = useMemo(
    () => buildItemLibraryDisplay(library, items),
    [library, items],
  );
  const { nodes } = useMemo(
    () => buildItemLibraryDisplay(library, visibleItems),
    [library, visibleItems],
  );

  const persist = useCallback(async (next) => {
    await onLibraryChange?.(next);
  }, [onLibraryChange]);

  const addCategory = useCallback(async () => {
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: 'New Category',
    });
    if (name == null) return;
    const { layout: next } = insertItemCategory(layout, {
      name: String(name).trim() || 'New Category',
      prefix: categoryPrefix,
    });
    setQuery('');
    await persist(next);
  }, [layout, persist, prompt, categoryPrefix]);

  const collapseAll = useCallback(() => {
    const next = new Set();
    for (const node of nodes) {
      if (node.kind === 'category' && node.children.length) next.add(node.id);
    }
    setCollapsed(next);
    setAllCollapsed(true);
  }, [nodes, setCollapsed, setAllCollapsed]);

  const expandAll = useCallback(() => {
    setCollapsed(new Set());
    setAllCollapsed(false);
  }, [setCollapsed, setAllCollapsed]);

  const toggleCategory = useCallback((id) => {
    // Search shows every match open; don't change the saved state behind it.
    if (query.trim()) return;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [query, setCollapsed]);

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
          await persist(renameItemCategory(layout, category.id, name));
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
          await persist(setItemCategoryIconColor(layout, category.id, next));
        },
      },
      { id: 'sep', separator: true },
      {
        id: 'delete',
        label: 'Delete Category',
        onSelect: async () => {
          const ok = await confirm(
            `Delete category “${category.name}”? Items stay in the library.`,
            { title: 'Delete Category', confirmLabel: 'Delete', tone: 'warning' },
          );
          if (!ok) return;
          await persist(deleteItemCategory(layout, category.id));
        },
      },
    ]);
  }, [openFromEvent, prompt, pickColor, confirm, layout, persist]);

  const openItemMenu = useCallback((event, item) => {
    const cats = Object.entries(layout.categories || {}).map(([id, c]) => ({
      id,
      name: c.name,
    }));
    openFromEvent(event, [
      {
        id: 'select',
        label: selectLabel,
        onSelect: () => onSelect?.(item.id),
      },
      ...(onRenameItem ? [{
        id: 'rename',
        label: 'Rename…',
        onSelect: () => { void onRenameItem(item); },
      }] : []),
      ...(onDeleteItem ? [{
        id: 'delete',
        label: 'Delete',
        onSelect: () => { void onDeleteItem(item); },
      }] : []),
      ...(cats.length || onRenameItem || onDeleteItem
        ? [{ id: 'sep-move', separator: true }]
        : []),
      ...cats.map((cat) => ({
        id: `move-${cat.id}`,
        label: `Move to “${cat.name}”`,
        onSelect: async () => {
          await persist(placeInItemLibraryOrder(layout, [item.id], {
            targetId: cat.id,
            edge: 'into',
          }));
        },
      })),
      ...(cats.length ? [{
        id: 'uncategorized',
        label: 'Remove from category',
        onSelect: async () => {
          const firstCat = (layout.itemOrder || []).find((id) => layout.categories?.[id]);
          if (!firstCat) return;
          await persist(placeInItemLibraryOrder(layout, [item.id], {
            targetId: firstCat,
            edge: 'before',
          }));
        },
      }] : []),
    ]);
  }, [openFromEvent, layout, persist, onSelect, onRenameItem, onDeleteItem, selectLabel]);

  const openPaneMenu = useCallback((event) => {
    // Only when clicking empty chrome / list background, not an item/category.
    if (event.target.closest('.bb-library-cat__item, .bb-library-cat__category, button, a, input, textarea, select')) {
      return;
    }
    openFromEvent(event, [
      ...(onNewItem ? [{
        id: 'new',
        label: newItemLabel,
        onSelect: () => { void onNewItem(); },
      }] : []),
      {
        id: 'add-category',
        label: 'Add Category…',
        onSelect: () => { void addCategory(); },
      },
      ...(onRefresh ? [{
        id: 'refresh',
        label: 'Refresh',
        onSelect: () => { void onRefresh(); },
      }] : []),
      { id: 'sep-collapse', separator: true },
      {
        id: 'collapse-all',
        label: allCollapsed ? 'Expand All' : 'Collapse All',
        onSelect: () => { if (allCollapsed) expandAll(); else collapseAll(); },
      },
    ]);
  }, [openFromEvent, onNewItem, newItemLabel, addCategory, onRefresh, allCollapsed, expandAll, collapseAll]);

  const renderItem = (item) => (
    <button
      key={item.id}
      type="button"
      className={`bb-library-cat__item${item.id === selectedId ? ' is-active' : ''}`}
      onClick={() => onSelect?.(item.id)}
      onContextMenu={(e) => openItemMenu(e, item)}
    >
      <span className="bb-library-cat__item-name">{item.name}</span>
      {renderMeta?.(item)}
    </button>
  );

  return (
    <aside className="bb-library-cat" onContextMenu={openPaneMenu}>
      <div className="bb-library-cat__head">
        <h2 {...(helpLibrary ? tutorialProps(helpLibrary) : {})}>{title}</h2>
        <div className="bb-library-cat__head-actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={() => { void addCategory(); }}
            title="Add category section header"
            {...(helpCategory ? helpProps(helpCategory) : {})}
          >
            Category
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            onClick={allCollapsed ? expandAll : collapseAll}
            title={allCollapsed ? 'Expand all sections' : 'Collapse all sections'}
            {...(helpCollapseAll ? helpProps(helpCollapseAll) : {})}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
          {headerActions}
        </div>
        <PanelSearch
          value={query}
          onChange={setQuery}
          placeholder={`Search ${title}`}
          ariaLabel={`Search ${title}`}
          helpId="library.search"
        />
      </div>
      {error && <p className="bb-muted is-bad bb-library-cat__error">{error}</p>}
      <div className="bb-library-cat__list" role="list">
        {items.length === 0 && nodes.every((n) => n.kind !== 'category') ? (
          <p className="bb-muted">{emptyMessage}</p>
        ) : null}
        {items.length > 0 && visibleItems.length === 0 ? (
          <p className="bb-muted">No matching items.</p>
        ) : null}
        {nodes.map((node) => {
          if (node.kind === 'item') {
            return (
              <div key={node.item.id} className="bb-library-cat__loose" role="listitem">
                {renderItem(node.item)}
              </div>
            );
          }
          if (node.kind !== 'category') return null;
          const isCollapsed = !query.trim() && collapsed.has(node.id);
          const iconStyle = node.iconColor ? { color: node.iconColor } : undefined;
          return (
            <div key={node.id} className="bb-library-cat__block">
              <div
                role="listitem"
                className={`bb-library-cat__category${isCollapsed ? ' is-collapsed' : ''}`}
                onContextMenu={(e) => openCategoryMenu(e, node)}
                {...(helpCategory ? tutorialProps(helpCategory) : {})}
              >
                <button
                  type="button"
                  className="bb-outliner-twist bb-content-category-twist"
                  aria-label={isCollapsed ? 'Expand section' : 'Collapse section'}
                  onClick={() => toggleCategory(node.id)}
                >
                  {node.children.length ? (isCollapsed ? '▸' : '▾') : '·'}
                </button>
                <span className="bb-library-cat__category-icon" style={iconStyle}>
                  <IconCategory />
                </span>
                <button
                  type="button"
                  className="bb-library-cat__category-name"
                  onClick={() => toggleCategory(node.id)}
                >
                  {node.name}
                </button>
                <span className="bb-muted">{node.children.length}</span>
              </div>
              {!isCollapsed && node.children.map((item) => (
                <div key={item.id} className="bb-library-cat__child">
                  {renderItem(item)}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
