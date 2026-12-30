import { useCallback, useMemo, useState } from 'react';
import { usePersistedCollapseSet } from '../../ui/usePersistedCollapseSet.js';
import {
  addCollisionShape,
  addPawnSocket,
  BUILTIN_PAWN_NODE_IDS,
  COLLISION_SHAPE_IDS,
  canReparentPawnNode,
  duplicatePawnNode,
  listPawnChildren,
  listPawnReparentTargets,
  normalizePlayerPawnHierarchy,
  placePawnNode,
  removePawnNode,
  updatePawnNode,
} from '../../characters/playerPawnHierarchy.js';
import {
  clearListDropTargetOnLeave,
  dataTransferHasType,
  getListDropEdge,
  LIST_DROP_INTO,
  listDropEdgeClass,
} from '../dnd/listDropEdge.js';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { HierarchyToolbar } from '../../ui/HierarchyToolbar.jsx';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { visiblePawnNodeIds } from './pawnHierarchySearch.js';

const PAWN_DRAG_MIME = 'application/x-bb-pawn-node';

function PawnNodeRow({
  node,
  depth,
  childCount,
  collapsed,
  selectedId,
  dropEdge,
  onSelect,
  onToggle,
  onContextMenu,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  disabled,
}) {
  const selected = selectedId === node.id;
  const hasChildren = childCount > 0;
  const canDrag = !disabled && !node.locked && !BUILTIN_PAWN_NODE_IDS.includes(node.id);
  return (
    <div
      className={`bb-characters__pawn-node-row bb-list-drop-line${selected ? ' is-selected' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
      style={{ paddingLeft: 4 + depth * 12 }}
      draggable={canDrag}
      onDragStart={(e) => onDragStart?.(e, node)}
      onDragOver={(e) => onDragOver?.(e, node)}
      onDragLeave={(e) => onDragLeave?.(e, node)}
      onDrop={(e) => onDrop?.(e, node)}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => onContextMenu?.(e, node)}
    >
      <button
        type="button"
        className="bb-outliner-twist bb-content-category-twist"
        disabled={disabled || !hasChildren}
        aria-label={collapsed ? 'Expand' : 'Collapse'}
        onClick={() => hasChildren && onToggle?.(node.id)}
      >
        {hasChildren ? (collapsed ? '▸' : '▾') : '·'}
      </button>
      <button
        type="button"
        className="bb-characters__pawn-node"
        disabled={disabled}
        onClick={() => onSelect?.(node.id)}
        onContextMenu={(e) => onContextMenu?.(e, node)}
      >
        <span className="bb-characters__pawn-node-name">{node.name}</span>
        <span className="bb-muted">
          {node.kind === 'collision' ? (node.shape || 'collision') : node.kind}
        </span>
      </button>
    </div>
  );
}

function renderTree(hierarchy, parentId, depth, props, out) {
  for (const child of listPawnChildren(hierarchy, parentId)) {
    if (props.visibleIds && !props.visibleIds.has(child.id)) continue;
    const kids = listPawnChildren(hierarchy, child.id);
    const visibleKids = props.visibleIds
      ? kids.filter((kid) => props.visibleIds.has(kid.id))
      : kids;
    const collapsed = props.searching ? false : props.collapsed.has(child.id);
    out.push(
      <PawnNodeRow
        key={child.id}
        node={child}
        depth={depth}
        childCount={visibleKids.length}
        collapsed={collapsed}
        selectedId={props.selectedId}
        dropEdge={props.dropTarget?.id === child.id ? props.dropTarget.edge : null}
        onSelect={props.onSelect}
        onToggle={props.onToggle}
        onContextMenu={props.onContextMenu}
        onDragStart={props.onDragStart}
        onDragOver={props.onDragOver}
        onDragLeave={props.onDragLeave}
        onDrop={props.onDrop}
        onDragEnd={props.onDragEnd}
        disabled={props.disabled}
      />,
    );
    if (!collapsed) {
      renderTree(hierarchy, child.id, depth + 1, props, out);
    }
  }
  return out;
}

function nodesWithChildren(hierarchy) {
  const ids = new Set();
  for (const node of hierarchy.nodes) {
    if (listPawnChildren(hierarchy, node.id).length > 0) ids.add(node.id);
  }
  return ids;
}

/** Collapsible nodes under the hierarchy root — kept collapsed by Expand All. */
function nestedNodesWithChildren(hierarchy) {
  const ids = new Set();
  for (const node of hierarchy.nodes) {
    if (node.id === 'root') continue;
    if (listPawnChildren(hierarchy, node.id).length > 0) ids.add(node.id);
  }
  return ids;
}

/**
 * Editable PlayerPawn hierarchy for the Characters left panel.
 * Tree + toolbar only — name / mesh / collision fields live in Details; move via gizmo.
 * Pass selectedId + onSelectNode to sync with the Controllers 3D preview.
 */
export function PawnHierarchyPanel({
  pawn,
  disabled = false,
  onChange,
  selectedId: selectedIdProp = undefined,
  onSelectNode = null,
}) {
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent, openContextMenu } = useEditorContextMenu();
  const hierarchy = useMemo(() => normalizePlayerPawnHierarchy(pawn), [pawn]);
  const [internalSelectedId, setInternalSelectedId] = useState('mesh');
  const controlled = typeof onSelectNode === 'function';
  const selectedId = controlled ? (selectedIdProp ?? null) : internalSelectedId;
  const setSelectedId = useCallback((id) => {
    if (controlled) onSelectNode(id);
    else setInternalSelectedId(id);
  }, [controlled, onSelectNode]);
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet('characters.pawnHierarchy');
  const [dropTarget, setDropTarget] = useState(null);
  const [query, setQuery] = useState('');
  const visibleIds = useMemo(() => visiblePawnNodeIds(hierarchy, query), [hierarchy, query]);
  const selected = hierarchy.nodes.find((n) => n.id === selectedId)
    || hierarchy.nodes.find((n) => n.id === 'root');

  const commit = useCallback((next) => {
    onChange?.(normalizePlayerPawnHierarchy(next));
  }, [onChange]);

  const addUnder = useCallback((name, parentId) => {
    const parent = parentId || selected?.id || 'attachments';
    const target = hierarchy.nodes.find((n) => n.id === parent);
    const safeParent = !target || target.kind === 'camera' ? 'attachments' : parent;
    const next = addPawnSocket(hierarchy, { parentId: safeParent, name });
    const added = next.nodes.find((n) => !hierarchy.nodes.some((o) => o.id === n.id));
    commit(next);
    if (added) {
      setQuery('');
      setSelectedId(added.id);
      setCollapsed((prev) => {
        const copy = new Set(prev);
        copy.delete(safeParent);
        return copy;
      });
    }
  }, [commit, hierarchy, selected?.id, setCollapsed, setSelectedId]);

  const addCollisionUnder = useCallback((shape = 'capsule', parentId) => {
    const parent = parentId
      || (selected?.kind === 'collisionFolder' || selected?.kind === 'collision'
        ? selected.id
        : 'collision');
    const next = addCollisionShape(hierarchy, { parentId: parent, shape });
    const added = next.nodes.find((n) => !hierarchy.nodes.some((o) => o.id === n.id));
    commit(next);
    if (added) {
      setQuery('');
      setSelectedId(added.id);
      setCollapsed((prev) => {
        const copy = new Set(prev);
        copy.delete(parent);
        copy.delete('collision');
        return copy;
      });
    }
  }, [commit, hierarchy, selected, setCollapsed, setSelectedId]);

  const collapseAll = useCallback(() => {
    setCollapsed(nodesWithChildren(hierarchy));
    setAllCollapsed(true);
  }, [hierarchy, setCollapsed, setAllCollapsed]);

  const expandAll = useCallback(() => {
    setCollapsed(nestedNodesWithChildren(hierarchy));
    setAllCollapsed(false);
  }, [hierarchy, setCollapsed, setAllCollapsed]);

  const toggleNode = useCallback((id) => {
    // Search shows every match open; don't change the saved state behind it.
    if (query.trim()) return;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [query, setCollapsed]);

  const promptCategory = useCallback(async (parentId = 'attachments') => {
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: 'New Category',
    });
    if (name == null) return;
    addUnder(String(name).trim() || 'New Category', parentId);
  }, [addUnder, prompt]);

  const canRemoveSelected = Boolean(
    selected
    && !selected.locked
    && !BUILTIN_PAWN_NODE_IDS.includes(selected.id),
  );

  const removeSelectedNode = useCallback(() => {
    if (disabled || !canRemoveSelected) return false;
    const parentId = selected.parentId || 'attachments';
    commit(removePawnNode(hierarchy, selected.id));
    setSelectedId(parentId);
    return true;
  }, [canRemoveSelected, commit, disabled, hierarchy, selected, setSelectedId]);

  const onPanelKeyDown = useCallback((event) => {
    if (disabled) return;
    if (event.key !== 'Delete' && event.key !== 'Backspace') return;
    const target = event.target;
    if (
      target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement
      || target?.isContentEditable
    ) return;
    // Keep Level Delete from reaching a selected actor while this hierarchy has focus.
    event.stopPropagation();
    if (!removeSelectedNode()) return;
    event.preventDefault();
  }, [disabled, removeSelectedNode]);

  const openAddMenu = useCallback((event) => {
    if (disabled) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const socketDisabled = !selected || selected.kind === 'camera';
    openContextMenu({
      clientX: rect.left,
      clientY: rect.bottom,
      items: [
        {
          id: 'add-socket',
          label: 'Socket',
          disabled: socketDisabled,
          onSelect: () => addUnder('Socket', selected?.id),
        },
        ...COLLISION_SHAPE_IDS.map((shape) => ({
          id: `add-${shape}`,
          label: shape.charAt(0).toUpperCase() + shape.slice(1),
          onSelect: () => addCollisionUnder(shape, 'collision'),
        })),
      ],
    });
  }, [addCollisionUnder, addUnder, disabled, openContextMenu, selected]);

  const onDragStart = useCallback((e, node) => {
    if (disabled || node.locked || BUILTIN_PAWN_NODE_IDS.includes(node.id)) {
      e.preventDefault();
      return;
    }
    setSelectedId(node.id);
    e.dataTransfer.setData(PAWN_DRAG_MIME, node.id);
    e.dataTransfer.setData('text/plain', node.id);
    e.dataTransfer.effectAllowed = 'move';
  }, [disabled, setSelectedId]);

  const onDragOver = useCallback((e, node) => {
    if (!dataTransferHasType(e.dataTransfer, [PAWN_DRAG_MIME])) return;
    e.preventDefault();
    e.stopPropagation();
    const allowInto = node.kind !== 'camera';
    const edge = getListDropEdge(e.clientY, e.currentTarget, { allowInto });
    setDropTarget({ id: node.id, edge });
  }, []);

  const onDragLeave = useCallback((e, node) => {
    clearListDropTargetOnLeave(e, () => {
      setDropTarget((prev) => (prev?.id === node.id ? null : prev));
    });
  }, []);

  const applyDrop = useCallback((dragId, targetId, edge) => {
    if (!dragId || !targetId || dragId === targetId) return;
    const next = placePawnNode(hierarchy, dragId, { targetId, edge });
    commit(next);
    setSelectedId(dragId);
    if (edge === LIST_DROP_INTO) {
      setCollapsed((prev) => {
        const copy = new Set(prev);
        copy.delete(targetId);
        return copy;
      });
    }
  }, [commit, hierarchy, setCollapsed, setSelectedId]);

  const onDrop = useCallback((e, node) => {
    e.preventDefault();
    e.stopPropagation();
    const dragId = e.dataTransfer.getData(PAWN_DRAG_MIME);
    const edge = dropTarget?.id === node.id
      ? dropTarget.edge
      : getListDropEdge(e.clientY, e.currentTarget, { allowInto: node.kind !== 'camera' });
    applyDrop(dragId, node.id, edge);
    setDropTarget(null);
  }, [applyDrop, dropTarget]);

  const onDragEnd = useCallback(() => setDropTarget(null), []);

  const openNodeMenu = useCallback((event, node) => {
    if (disabled || !node) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(node.id);

    const kids = listPawnChildren(hierarchy, node.id);
    const isCollapsed = collapsed.has(node.id);
    const canAddChild = node.kind !== 'camera';
    const canAddCollision = node.kind === 'collisionFolder'
      || node.kind === 'collision'
      || node.id === 'collision'
      || node.id === 'root';
    const isCustom = !node.locked && !BUILTIN_PAWN_NODE_IDS.includes(node.id);
    const isCollision = node.kind === 'collision';
    const moveTargets = isCustom
      ? listPawnReparentTargets(hierarchy, node.id)
      : [];

    openFromEvent(event, [
      {
        id: 'select',
        label: 'Select',
        onSelect: () => setSelectedId(node.id),
      },
      ...(isCustom ? [{
        id: 'rename',
        label: 'Rename…',
        onSelect: async () => {
          const name = await prompt(isCollision ? 'Collision name' : 'Socket name', {
            title: 'Rename',
            initialValue: node.name,
          });
          if (name == null || name === node.name) return;
          commit(updatePawnNode(hierarchy, node.id, { name }));
        },
      }] : []),
      { id: 'sep-add', separator: true },
      ...(canAddCollision ? COLLISION_SHAPE_IDS.map((shape) => ({
        id: `add-col-${shape}`,
        label: `Add ${shape.charAt(0).toUpperCase()}${shape.slice(1)}`,
        onSelect: () => addCollisionUnder(shape, node.id === 'root' ? 'collision' : node.id),
      })) : []),
      ...(canAddChild && !isCollision ? [
        {
          id: 'add-socket',
          label: 'Add Socket',
          onSelect: () => addUnder('Socket', node.id),
        },
        {
          id: 'add-category',
          label: 'Add Category…',
          onSelect: () => { void promptCategory(node.id); },
        },
      ] : []),
      ...(isCustom ? [{
        id: 'duplicate',
        label: 'Duplicate',
        onSelect: () => {
          const { hierarchy: next, newRootId } = duplicatePawnNode(hierarchy, node.id);
          commit(next);
          if (newRootId) setSelectedId(newRootId);
        },
      }] : []),
      ...(isCollision ? [
        { id: 'sep-shape', separator: true },
        ...COLLISION_SHAPE_IDS.filter((shape) => shape !== node.shape).map((shape) => ({
          id: `shape-${shape}`,
          label: `Change to ${shape.charAt(0).toUpperCase()}${shape.slice(1)}`,
          onSelect: () => commit(updatePawnNode(hierarchy, node.id, { shape })),
        })),
      ] : []),
      ...(kids.length ? [
        { id: 'sep-expand', separator: true },
        {
          id: 'toggle',
          label: isCollapsed ? 'Expand' : 'Collapse',
          onSelect: () => toggleNode(node.id),
        },
      ] : []),
      {
        id: 'expand-all',
        label: 'Expand All',
        onSelect: expandAll,
      },
      {
        id: 'collapse-all',
        label: 'Collapse All',
        onSelect: collapseAll,
      },
      ...(moveTargets.length ? [
        { id: 'sep-move', separator: true },
        ...moveTargets.map((t) => ({
          id: `move-${t.id}`,
          label: `Move to “${t.name}”`,
          onSelect: () => {
            if (!canReparentPawnNode(hierarchy, node.id, t.id)) return;
            commit(updatePawnNode(hierarchy, node.id, { parentId: t.id }));
          },
        })),
      ] : []),
      { id: 'sep-edit', separator: true },
      {
        id: 'reset-pos',
        label: 'Reset Position',
        onSelect: () => commit(updatePawnNode(hierarchy, node.id, {
          position: { x: 0, y: 0, z: 0 },
        })),
      },
      ...((node.kind === 'mesh' || node.kind === 'socket') ? [
        {
          id: 'set-mesh',
          label: 'Set Mesh Asset Id…',
          onSelect: async () => {
            const value = await prompt('Mesh asset id', {
              title: 'Mesh Asset',
              initialValue: node.meshAssetId || '',
            });
            if (value == null) return;
            commit(updatePawnNode(hierarchy, node.id, {
              meshAssetId: String(value).trim() || null,
            }));
          },
        },
        ...(node.meshAssetId ? [{
          id: 'clear-mesh',
          label: 'Clear Mesh Asset',
          onSelect: () => commit(updatePawnNode(hierarchy, node.id, {
            meshAssetId: null,
          })),
        }] : []),
      ] : []),
      ...(isCustom ? [
        { id: 'sep-delete', separator: true },
        {
          id: 'delete',
          label: 'Delete',
          onSelect: async () => {
            const ok = await confirm(`Delete “${node.name}” and its children?`, {
              title: isCollision ? 'Delete Collision' : 'Delete Socket',
              confirmLabel: 'Delete',
              tone: 'danger',
            });
            if (!ok) return;
            const parentId = node.parentId || 'attachments';
            commit(removePawnNode(hierarchy, node.id));
            setSelectedId(parentId);
          },
        },
      ] : []),
    ]);
  }, [
    addCollisionUnder,
    addUnder,
    collapseAll,
    collapsed,
    commit,
    confirm,
    disabled,
    expandAll,
    hierarchy,
    openFromEvent,
    prompt,
    promptCategory,
    setSelectedId,
    toggleNode,
  ]);

  const openPaneMenu = useCallback((event) => {
    if (disabled) return;
    if (event.target.closest('.bb-characters__pawn-node-row, .bb-characters__pawn-node, button, a, input, textarea, select, label')) {
      return;
    }
    openFromEvent(event, [
      {
        id: 'add-capsule',
        label: 'Add Capsule',
        onSelect: () => addCollisionUnder('capsule', 'collision'),
      },
      {
        id: 'add-socket',
        label: 'Add Socket',
        onSelect: () => addUnder('Socket', 'attachments'),
      },
      {
        id: 'add-category',
        label: 'Add Category…',
        onSelect: () => { void promptCategory('attachments'); },
      },
      { id: 'sep-collapse', separator: true },
      {
        id: 'collapse-all',
        label: allCollapsed ? 'Expand All' : 'Collapse All',
        onSelect: allCollapsed ? expandAll : collapseAll,
      },
    ]);
  }, [addCollisionUnder, addUnder, allCollapsed, collapseAll, disabled, expandAll, openFromEvent, promptCategory]);

  const rows = [];
  renderTree(hierarchy, null, 0, {
    selectedId: selected?.id,
    onSelect: setSelectedId,
    onToggle: toggleNode,
    onContextMenu: openNodeMenu,
    onDragStart,
    onDragOver,
    onDragLeave,
    onDrop,
    onDragEnd,
    dropTarget,
    collapsed,
    disabled,
    visibleIds,
    searching: Boolean(query.trim()),
  }, rows);

  return (
    <div
      className="bb-characters__pawn"
      tabIndex={-1}
      onPointerDown={(event) => {
        if (event.target.closest('input, textarea, select')) return;
        event.currentTarget.focus();
      }}
      onKeyDown={onPanelKeyDown}
      onContextMenu={openPaneMenu}
    >
      <div className="bb-characters__pawn-head">
        <HierarchyToolbar
          disabled={disabled}
          addTitle="Add a socket under the selection, or a collision shape under Collision"
          onAdd={openAddMenu}
          groupLabel="Category"
          groupTitle="Add a category group under Attachments"
          onGroup={() => { void promptCategory('attachments'); }}
          allCollapsed={allCollapsed}
          onToggleCollapse={allCollapsed ? expandAll : collapseAll}
        />
      </div>
      <div className="bb-panel-search-bar">
        <PanelSearch
          value={query}
          onChange={setQuery}
          placeholder="Search hierarchy"
          ariaLabel="Search hierarchy"
          disabled={disabled}
          helpId="characters.hierarchySearch"
        />
      </div>

      <div className="bb-characters__pawn-tree">
        {rows}
      </div>
    </div>
  );
}
