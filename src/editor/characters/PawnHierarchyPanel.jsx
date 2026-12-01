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
import { CollisionShapeFields } from './CollisionShapeFields.jsx';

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
    const kids = listPawnChildren(hierarchy, child.id);
    const collapsed = props.collapsed.has(child.id);
    out.push(
      <PawnNodeRow
        key={child.id}
        node={child}
        depth={depth}
        childCount={kids.length}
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
 * Editable PlayerPawn hierarchy for the Characters Hierarchy tab.
 */
export function PawnHierarchyPanel({
  pawn,
  disabled = false,
  onChange,
}) {
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const hierarchy = useMemo(() => normalizePlayerPawnHierarchy(pawn), [pawn]);
  const [selectedId, setSelectedId] = useState('mesh');
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet('characters.pawnHierarchy');
  const [dropTarget, setDropTarget] = useState(null);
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
      setSelectedId(added.id);
      setCollapsed((prev) => {
        const copy = new Set(prev);
        copy.delete(safeParent);
        return copy;
      });
    }
  }, [commit, hierarchy, selected?.id, setCollapsed]);

  const addCollisionUnder = useCallback((shape = 'capsule', parentId) => {
    const parent = parentId
      || (selected?.kind === 'collisionFolder' || selected?.kind === 'collision'
        ? selected.id
        : 'collision');
    const next = addCollisionShape(hierarchy, { parentId: parent, shape });
    const added = next.nodes.find((n) => !hierarchy.nodes.some((o) => o.id === n.id));
    commit(next);
    if (added) {
      setSelectedId(added.id);
      setCollapsed((prev) => {
        const copy = new Set(prev);
        copy.delete(parent);
        copy.delete('collision');
        return copy;
      });
    }
  }, [commit, hierarchy, selected?.id, selected?.kind, setCollapsed]);

  const collapseAll = useCallback(() => {
    setCollapsed(nodesWithChildren(hierarchy));
    setAllCollapsed(true);
  }, [hierarchy, setCollapsed, setAllCollapsed]);

  const expandAll = useCallback(() => {
    setCollapsed(nestedNodesWithChildren(hierarchy));
    setAllCollapsed(false);
  }, [hierarchy, setCollapsed, setAllCollapsed]);

  const toggleNode = useCallback((id) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [setCollapsed]);

  const promptCategory = useCallback(async (parentId = 'attachments') => {
    const name = await prompt('Category name', {
      title: 'Add Category',
      initialValue: 'New Category',
    });
    if (name == null) return;
    addUnder(String(name).trim() || 'New Category', parentId);
  }, [addUnder, prompt]);

  const onDragStart = useCallback((e, node) => {
    if (disabled || node.locked || BUILTIN_PAWN_NODE_IDS.includes(node.id)) {
      e.preventDefault();
      return;
    }
    setSelectedId(node.id);
    e.dataTransfer.setData(PAWN_DRAG_MIME, node.id);
    e.dataTransfer.setData('text/plain', node.id);
    e.dataTransfer.effectAllowed = 'move';
  }, [disabled]);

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
  }, [commit, hierarchy, setCollapsed]);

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
  }, rows);

  return (
    <div className="bb-characters__pawn" onContextMenu={openPaneMenu}>
      <div className="bb-characters__pawn-head">
        <div className="bb-characters__pawn-head-actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled}
            title="Add a category group under Attachments"
            onClick={() => { void promptCategory('attachments'); }}
          >
            Category
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled}
            title={allCollapsed ? 'Expand root only' : 'Collapse all sections'}
            onClick={allCollapsed ? expandAll : collapseAll}
          >
            {allCollapsed ? 'Expand All' : 'Collapse All'}
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled}
            title="Add a collision capsule under Collision"
            onClick={() => addCollisionUnder('capsule', 'collision')}
          >
            Capsule
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || !selected || selected.kind === 'camera'}
            title="Add a socket under the selected node"
            onClick={() => addUnder('Socket', selected?.id)}
          >
            Add
          </button>
        </div>
      </div>

      <div className="bb-characters__pawn-tree">
        {rows}
      </div>

      <div className="bb-characters__clip-actions">
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={disabled || !selected || selected.locked || BUILTIN_PAWN_NODE_IDS.includes(selected.id)}
          onClick={() => {
            const parentId = selected.parentId || 'attachments';
            commit(removePawnNode(hierarchy, selected.id));
            setSelectedId(parentId);
          }}
        >
          Remove
        </button>
      </div>

      {selected && (
        <div className="bb-characters__pawn-detail">
          <label className="bb-field">
            <span className="bb-field-caption">Name</span>
            <input
              className="bb-input"
              disabled={disabled || selected.locked}
              value={selected.name}
              onChange={(e) => commit(updatePawnNode(hierarchy, selected.id, {
                name: e.target.value,
              }))}
            />
          </label>
          <label className="bb-field">
            <span className="bb-field-caption">Local position (eu)</span>
            <div className="bb-axis-row">
              {['x', 'y', 'z'].map((axis) => (
                <input
                  key={axis}
                  className="bb-input"
                  type="number"
                  step={10}
                  disabled={disabled}
                  value={selected.position?.[axis] ?? 0}
                  aria-label={`${selected.name} ${axis}`}
                  onChange={(e) => commit(updatePawnNode(hierarchy, selected.id, {
                    position: { [axis]: Number(e.target.value) },
                  }))}
                />
              ))}
            </div>
          </label>
          {(selected.kind === 'mesh' || selected.kind === 'socket') && (
            <label className="bb-field">
              <span className="bb-field-caption">Mesh asset id (optional)</span>
              <input
                className="bb-input"
                disabled={disabled}
                value={selected.meshAssetId || ''}
                placeholder={selected.kind === 'mesh' ? 'Uses character mesh when empty' : ''}
                onChange={(e) => commit(updatePawnNode(hierarchy, selected.id, {
                  meshAssetId: e.target.value.trim() || null,
                }))}
              />
            </label>
          )}
          {selected.kind === 'collision' && (
            <CollisionShapeFields
              shape={selected}
              disabled={disabled}
              onChange={(partial) => commit(updatePawnNode(hierarchy, selected.id, partial))}
            />
          )}
        </div>
      )}
    </div>
  );
}
