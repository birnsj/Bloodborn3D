import { useCallback, useMemo, useState } from 'react';
import { usePersistedCollapseSet } from '../../ui/usePersistedCollapseSet.js';
import {
  clearListDropTargetOnLeave,
  dataTransferHasType,
  getListDropEdge,
  LIST_DROP_INTO,
  listDropEdgeClass,
} from '../dnd/listDropEdge.js';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import {
  nestedOwnedMapActorsWithChildren,
  ownedMapActorKind,
  ownedMapActorsWithChildren,
  ownedMapHierarchyChildren,
  ownedMapHierarchyRoots,
  visibleOwnedMapActorIds,
} from './ownedMapHierarchy.js';

const HIERARCHY_DRAG = 'application/x-bb-owned-map-hierarchy';

function HierarchyRow({
  actor,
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
  const selected = selectedId === actor.id;
  const hasChildren = childCount > 0;
  return (
    <div
      className={`bb-owned-map-hierarchy__row bb-list-drop-line${selected ? ' is-selected' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
      style={{ paddingLeft: 4 + depth * 12 }}
      draggable={!disabled}
      onDragStart={(e) => onDragStart?.(e, actor)}
      onDragOver={(e) => onDragOver?.(e, actor)}
      onDragLeave={(e) => onDragLeave?.(e, actor)}
      onDrop={(e) => onDrop?.(e, actor)}
      onDragEnd={onDragEnd}
      onContextMenu={(e) => onContextMenu?.(e, actor)}
    >
      <button
        type="button"
        className="bb-outliner-twist bb-content-category-twist"
        disabled={disabled || !hasChildren}
        aria-label={collapsed ? 'Expand' : 'Collapse'}
        onClick={() => hasChildren && onToggle?.(actor.id)}
      >
        {hasChildren ? (collapsed ? '▸' : '▾') : '·'}
      </button>
      <button
        type="button"
        className="bb-owned-map-hierarchy__node"
        disabled={disabled}
        onClick={() => onSelect?.(actor.id)}
        onContextMenu={(e) => onContextMenu?.(e, actor)}
      >
        <span className="bb-owned-map-hierarchy__name">{actor.name || actor.id}</span>
        <span className="bb-muted">{ownedMapActorKind(actor)}</span>
      </button>
    </div>
  );
}

function socketMatchesQuery(socket, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return true;
  return String(socket.name || '').toLowerCase().includes(needle)
    || String(socket.id || '').toLowerCase().includes(needle);
}

function SocketRow({
  socket,
  depth,
  selectedSocketId,
  disabled,
  onSelectSocket,
  onRenameSocket,
}) {
  return (
    <div
      key={socket.id}
      className={`bb-owned-map-hierarchy__row bb-list-drop-line${selectedSocketId === socket.id ? ' is-selected' : ''}`}
      style={{ paddingLeft: 4 + depth * 12 }}
    >
      <span className="bb-outliner-twist bb-content-category-twist">·</span>
      <button
        type="button"
        className="bb-owned-map-hierarchy__node"
        disabled={disabled}
        onClick={() => onSelectSocket?.(socket.id)}
        onDoubleClick={() => {
          if (disabled || !onRenameSocket) return;
          onRenameSocket(socket.id);
        }}
      >
        <span className="bb-owned-map-hierarchy__name">{socket.name || socket.id}</span>
        <span className="bb-muted">socket</span>
      </button>
    </div>
  );
}

function renderTree(world, parentId, depth, props, out) {
  const children = parentId
    ? ownedMapHierarchyChildren(world, parentId)
    : ownedMapHierarchyRoots(world);
  for (const child of children) {
    if (props.visibleIds && !props.visibleIds.has(child.id)) continue;
    const kids = ownedMapHierarchyChildren(world, child.id);
    const visibleKids = props.visibleIds
      ? kids.filter((kid) => props.visibleIds.has(kid.id))
      : kids;
    const childSockets = (props.sockets || []).filter((socket) => (
      socket.parentId === child.id && socketMatchesQuery(socket, props.query)
    ));
    const collapsed = props.searching ? false : props.collapsed.has(child.id);
    out.push(
      <HierarchyRow
        key={child.id}
        actor={child}
        depth={depth}
        childCount={visibleKids.length + childSockets.length}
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
      for (const socket of childSockets) {
        out.push(
          <SocketRow
            key={socket.id}
            socket={socket}
            depth={depth + 1}
            selectedSocketId={props.selectedSocketId}
            disabled={props.disabled}
            onSelectSocket={props.onSelectSocket}
            onRenameSocket={props.onRenameSocket}
          />,
        );
      }
      renderTree(world, child.id, depth + 1, props, out);
    }
  }
  if (!parentId) {
    for (const socket of (props.sockets || []).filter((entry) => (
      !entry.parentId && socketMatchesQuery(entry, props.query)
    ))) {
      out.push(
        <SocketRow
          key={socket.id}
          socket={socket}
          depth={0}
          selectedSocketId={props.selectedSocketId}
          disabled={props.disabled}
          onSelectSocket={props.onSelectSocket}
          onRenameSocket={props.onRenameSocket}
        />,
      );
    }
  }
  return out;
}

/**
 * Left actor hierarchy for an owned-map editor (Prefab Editor, Sky Works). Same toolbar / search /
 * tree format as the Avatars pawn hierarchy: Folder, Collapse All, Add, Remove.
 */
export function OwnedMapHierarchyPanel({
  session,
  world,
  selectedActorIds,
  disabled = false,
  collapseKey = 'ownedMap.hierarchy',
  rootLabel = 'map',
  sockets = null,
  selectedSocketId = null,
  onSelectSocket = null,
  onAddSocket = null,
  onRemoveSocket = null,
  onRenameSocket = null,
}) {
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const selectedId = selectedActorIds?.[0] || null;
  const selected = selectedId ? world?.getActor(selectedId) : null;
  const {
    collapsed,
    setCollapsed,
    allCollapsed,
    setAllCollapsed,
  } = usePersistedCollapseSet(collapseKey);
  const [dropTarget, setDropTarget] = useState(null);
  const [query, setQuery] = useState('');
  const visibleIds = useMemo(() => visibleOwnedMapActorIds(world, query), [world, query]);

  const selectActor = useCallback((id) => {
    session?.selectActor(id);
    onSelectSocket?.(null);
  }, [session, onSelectSocket]);

  const addFolder = useCallback((parentId = null) => {
    if (!session || disabled) return null;
    const folder = session.addFolder({ name: 'Folder', parentId });
    if (folder && parentId) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
    }
    setQuery('');
    return folder;
  }, [disabled, session, setCollapsed]);

  const promptFolder = useCallback(async (parentId = null) => {
    const name = await prompt('Folder name', {
      title: parentId ? 'Add Folder' : 'New Folder',
      initialValue: 'Folder',
    });
    if (name == null) return;
    const folder = session.addFolder({
      name: String(name).trim() || 'Folder',
      parentId,
    });
    if (folder && parentId) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(parentId);
        return next;
      });
    }
    setQuery('');
  }, [prompt, session, setCollapsed]);

  const collapseAll = useCallback(() => {
    setCollapsed(ownedMapActorsWithChildren(world));
    setAllCollapsed(true);
  }, [world, setCollapsed, setAllCollapsed]);

  const expandAll = useCallback(() => {
    setCollapsed(nestedOwnedMapActorsWithChildren(world));
    setAllCollapsed(false);
  }, [world, setCollapsed, setAllCollapsed]);

  const toggleNode = useCallback((id) => {
    if (query.trim()) return;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, [query, setCollapsed]);

  const onDragStart = useCallback((e, actor) => {
    if (disabled || !actor) {
      e.preventDefault();
      return;
    }
    selectActor(actor.id);
    e.dataTransfer.setData(HIERARCHY_DRAG, actor.id);
    e.dataTransfer.setData('text/plain', actor.id);
    e.dataTransfer.effectAllowed = 'move';
  }, [disabled, selectActor]);

  const onDragOver = useCallback((e, actor) => {
    if (!dataTransferHasType(e.dataTransfer, [HIERARCHY_DRAG])) return;
    e.preventDefault();
    e.stopPropagation();
    const edge = getListDropEdge(e.clientY, e.currentTarget, { allowInto: true });
    setDropTarget({ id: actor.id, edge });
  }, []);

  const onDragLeave = useCallback((e, actor) => {
    clearListDropTargetOnLeave(e, () => {
      setDropTarget((prev) => (prev?.id === actor.id ? null : prev));
    });
  }, []);

  const onDrop = useCallback((e, actor) => {
    e.preventDefault();
    e.stopPropagation();
    const dragId = e.dataTransfer.getData(HIERARCHY_DRAG);
    const edge = dropTarget?.id === actor.id
      ? dropTarget.edge
      : getListDropEdge(e.clientY, e.currentTarget, { allowInto: true });
    session?.placeActor(dragId, { targetId: actor.id, edge });
    if (edge === LIST_DROP_INTO) {
      setCollapsed((prev) => {
        const next = new Set(prev);
        next.delete(actor.id);
        return next;
      });
    }
    setDropTarget(null);
  }, [dropTarget, session, setCollapsed]);

  const onDragEnd = useCallback(() => setDropTarget(null), []);

  const openNodeMenu = useCallback((event, actor) => {
    if (disabled || !actor) return;
    event.preventDefault();
    event.stopPropagation();
    selectActor(actor.id);
    const kids = ownedMapHierarchyChildren(world, actor.id);
    const isCollapsed = collapsed.has(actor.id);
    openFromEvent(event, [
      { id: 'select', label: 'Select', onSelect: () => selectActor(actor.id) },
      {
        id: 'rename',
        label: 'Rename…',
        onSelect: async () => {
          const name = await prompt('Actor name', {
            title: 'Rename',
            initialValue: actor.name,
          });
          if (name == null || name === actor.name) return;
          session.renameActor(actor.id, name);
        },
      },
      { id: 'sep-add', separator: true },
      {
        id: 'add-folder',
        label: 'Add Folder',
        onSelect: () => { void promptFolder(actor.id); },
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        onSelect: () => {
          session.selectActor(actor.id);
          session.duplicateSelected({ offset: { x: 0, y: 0, z: 0 } });
        },
      },
      ...(kids.length ? [
        { id: 'sep-expand', separator: true },
        {
          id: 'toggle',
          label: isCollapsed ? 'Expand' : 'Collapse',
          onSelect: () => toggleNode(actor.id),
        },
      ] : []),
      { id: 'expand-all', label: 'Expand All', onSelect: expandAll },
      { id: 'collapse-all', label: 'Collapse All', onSelect: collapseAll },
      ...(actor.parentId ? [
        { id: 'sep-move', separator: true },
        {
          id: 'unparent',
          label: 'Move to Root',
          onSelect: () => session.reparentActorTo(actor.id, null),
        },
      ] : []),
      { id: 'sep-delete', separator: true },
      {
        id: 'delete',
        label: 'Delete',
        onSelect: async () => {
          const ok = await confirm(`Delete “${actor.name}” and its children?`, {
            title: 'Delete',
            confirmLabel: 'Delete',
            tone: 'danger',
          });
          if (!ok) return;
          session.selectActor(actor.id);
          session.deleteSelected();
        },
      },
    ]);
  }, [
    collapseAll,
    collapsed,
    confirm,
    disabled,
    expandAll,
    openFromEvent,
    prompt,
    promptFolder,
    selectActor,
    session,
    toggleNode,
    world,
  ]);

  const openPaneMenu = useCallback((event) => {
    if (disabled) return;
    if (event.target.closest('.bb-owned-map-hierarchy__row, button, a, input, textarea, select, label')) {
      return;
    }
    openFromEvent(event, [
      { id: 'add-folder', label: 'Add Folder', onSelect: () => { void promptFolder(null); } },
      { id: 'sep-collapse', separator: true },
      {
        id: 'collapse-all',
        label: allCollapsed ? 'Expand All' : 'Collapse All',
        onSelect: allCollapsed ? expandAll : collapseAll,
      },
    ]);
  }, [allCollapsed, collapseAll, disabled, expandAll, openFromEvent, promptFolder]);

  const rows = [];
  if (world) {
    renderTree(world, null, 0, {
      selectedId,
      onSelect: selectActor,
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
      sockets,
      selectedSocketId,
      onSelectSocket,
      onRenameSocket,
      query,
    }, rows);
  }

  return (
    <div className="bb-owned-map-hierarchy" onContextMenu={openPaneMenu}>
      <div className="bb-owned-map-hierarchy__head">
        <div className="bb-owned-map-hierarchy__head-actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled}
            title={`Add a folder at the ${rootLabel} root`}
            onClick={() => { void promptFolder(null); }}
          >
            Folder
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
            title="Add a folder under the selected actor"
            onClick={() => addFolder(selected?.id || null)}
          >
            Add
          </button>
          {onAddSocket ? (
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={disabled}
              title="Add a socket under the selected actor"
              onClick={() => onAddSocket(selected?.id || null)}
            >
              Socket
            </button>
          ) : null}
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || (!selected && !selectedSocketId)}
            title={selectedSocketId ? 'Remove the selected socket' : 'Remove the selected actor'}
            onClick={() => {
              if (selectedSocketId) onRemoveSocket?.(selectedSocketId);
              else session.deleteSelected();
            }}
          >
            Remove
          </button>
        </div>
      </div>
      <div className="bb-panel-search-bar">
        <PanelSearch
          value={query}
          onChange={setQuery}
          placeholder="Search hierarchy"
          ariaLabel="Search hierarchy"
          disabled={disabled}
          helpId="ownedMap.hierarchySearch"
        />
      </div>
      <div className="bb-owned-map-hierarchy__tree">
        {rows.length ? rows : <p className="bb-muted bb-owned-map-hierarchy__empty">No actors yet. Drop a mesh, prefab, or FX, or add a folder.</p>}
      </div>
    </div>
  );
}
