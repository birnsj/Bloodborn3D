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
import { HierarchyToolbar } from '../../ui/HierarchyToolbar.jsx';
import { PanelSearch } from '../../ui/PanelSearch.jsx';
import { buildCreationCategories } from '../creation/creationTools.js';
import { loadCreationToolbarPrefs } from '../creation/creationToolbarPrefs.js';
import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import {
  nestedOwnedMapActorsWithChildren,
  ownedMapActorKind,
  ownedMapActorsWithChildren,
  ownedMapHierarchyChildren,
  ownedMapHierarchyRoots,
  ownedMapSocketChildren,
  visibleOwnedMapActorIds,
} from './ownedMapHierarchy.js';

/** Primitive tools currently listed on the Level Editor creation toolbar. */
function ownedMapPrimitiveTools() {
  const prefs = loadCreationToolbarPrefs();
  const geometry = buildCreationCategories([], {
    showAllShapes: prefs.showAllShapes === true,
  }).find((category) => category.id === 'geometry');
  return (geometry?.tools || []).filter((tool) => tool.placeKind === 'primitive');
}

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
  childCount,
  collapsed,
  selectedSocketId,
  dropEdge,
  disabled,
  onSelectSocket,
  onRenameSocket,
  onContextMenu,
  onToggle,
  onDragOver,
  onDragLeave,
  onDrop,
}) {
  const hasChildren = childCount > 0;
  return (
    <div
      key={socket.id}
      className={`bb-owned-map-hierarchy__row bb-list-drop-line${selectedSocketId === socket.id ? ' is-selected' : ''}${dropEdge ? ` ${listDropEdgeClass(dropEdge)}` : ''}`}
      style={{ paddingLeft: 4 + depth * 12 }}
      onContextMenu={(e) => onContextMenu?.(e, socket)}
      onDragOver={(e) => onDragOver?.(e, socket)}
      onDragLeave={(e) => onDragLeave?.(e, socket)}
      onDrop={(e) => onDrop?.(e, socket)}
    >
      <button
        type="button"
        className="bb-outliner-twist bb-content-category-twist"
        disabled={disabled || !hasChildren}
        aria-label={collapsed ? 'Expand' : 'Collapse'}
        onClick={() => hasChildren && onToggle?.(socket.id)}
      >
        {hasChildren ? (collapsed ? '▸' : '▾') : '·'}
      </button>
      <button
        type="button"
        className="bb-owned-map-hierarchy__node"
        disabled={disabled}
        onClick={() => onSelectSocket?.(socket.id)}
        onContextMenu={(e) => onContextMenu?.(e, socket)}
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

function renderSocketBranch(world, socket, depth, props, out) {
  const kids = ownedMapSocketChildren(world, socket.id);
  const visibleKids = props.visibleIds
    ? kids.filter((kid) => props.visibleIds.has(kid.id))
    : kids;
  const collapsed = props.searching ? false : props.collapsed.has(socket.id);
  out.push(
    <SocketRow
      key={socket.id}
      socket={socket}
      depth={depth}
      childCount={visibleKids.length}
      collapsed={collapsed}
      selectedSocketId={props.selectedSocketId}
      dropEdge={props.dropTarget?.id === socket.id ? props.dropTarget.edge : null}
      disabled={props.disabled}
      onSelectSocket={props.onSelectSocket}
      onRenameSocket={props.onRenameSocket}
      onContextMenu={props.onSocketContextMenu}
      onToggle={props.onToggle}
      onDragOver={props.onSocketDragOver}
      onDragLeave={props.onSocketDragLeave}
      onDrop={props.onSocketDrop}
    />,
  );
  if (collapsed) return;
  for (const child of visibleKids) {
    const nested = ownedMapHierarchyChildren(world, child.id);
    const visibleNested = props.visibleIds
      ? nested.filter((kid) => props.visibleIds.has(kid.id))
      : nested;
    const childSockets = (props.sockets || []).filter((entry) => (
      entry.parentId === child.id && socketMatchesQuery(entry, props.query)
    ));
    const childCollapsed = props.searching ? false : props.collapsed.has(child.id);
    out.push(
      <HierarchyRow
        key={child.id}
        actor={child}
        depth={depth + 1}
        childCount={visibleNested.length + childSockets.length}
        collapsed={childCollapsed}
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
    if (!childCollapsed) {
      for (const nestedSocket of childSockets) {
        renderSocketBranch(world, nestedSocket, depth + 2, props, out);
      }
      renderTree(world, child.id, depth + 2, props, out);
    }
  }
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
        renderSocketBranch(world, socket, depth + 1, props, out);
      }
      renderTree(world, child.id, depth + 1, props, out);
    }
  }
  if (!parentId) {
    for (const socket of (props.sockets || []).filter((entry) => (
      !entry.parentId && socketMatchesQuery(entry, props.query)
    ))) {
      renderSocketBranch(world, socket, 0, props, out);
    }
  }
  return out;
}

/**
 * Left actor hierarchy for an owned-map editor (Prefab Editor, Sky Works). Add lists the
 * element types that editor supports; Collapse All matches the other left-panel toolbars.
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
  characterConstruction = false,
}) {
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent, openContextMenu } = useEditorContextMenu();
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

  const revealParent = useCallback((parentId) => {
    if (!parentId) return;
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(parentId);
      return next;
    });
  }, [setCollapsed]);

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
    if (folder) revealParent(parentId);
    setQuery('');
  }, [prompt, revealParent, session]);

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

  const onSocketDragOver = useCallback((e, socket) => {
    const hierarchy = dataTransferHasType(e.dataTransfer, [HIERARCHY_DRAG]);
    const mesh = dataTransferHasType(e.dataTransfer, [ASSET_DRAG_MIME]);
    if (!hierarchy && !mesh) return;
    e.preventDefault();
    e.stopPropagation();
    setDropTarget({ id: socket.id, edge: LIST_DROP_INTO });
  }, []);

  const onSocketDragLeave = useCallback((e, socket) => {
    clearListDropTargetOnLeave(e, () => {
      setDropTarget((prev) => (prev?.id === socket.id ? null : prev));
    });
  }, []);

  const onSocketDrop = useCallback((e, socket) => {
    e.preventDefault();
    e.stopPropagation();
    const dragId = e.dataTransfer.getData(HIERARCHY_DRAG);
    if (dragId) {
      session?.placeActor(dragId, { socketId: socket.id });
    } else {
      let payload = null;
      try {
        payload = JSON.parse(e.dataTransfer.getData(ASSET_DRAG_MIME) || 'null');
      } catch {
        payload = null;
      }
      const kind = payload?.kind || payload?.type;
      if (kind === 'mesh' && payload?.id) {
        session?.placeMeshAsset(
          { id: payload.id, name: payload.name || 'Static Mesh' },
          { x: 0, y: 0, z: 0 },
          { parentId: socket.id, snapY: false },
        );
      }
    }
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(socket.id);
      return next;
    });
    setDropTarget(null);
  }, [session, setCollapsed]);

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

  const openSocketMenu = useCallback((event, socket) => {
    if (disabled || !socket) return;
    event.preventDefault();
    event.stopPropagation();
    onSelectSocket?.(socket.id);
    openFromEvent(event, [
      { id: 'select', label: 'Select', onSelect: () => onSelectSocket?.(socket.id) },
      ...(onRenameSocket ? [{
        id: 'rename',
        label: 'Rename…',
        onSelect: () => { onRenameSocket(socket.id); },
      }] : []),
      { id: 'sep-delete', separator: true },
      {
        id: 'delete',
        label: 'Delete',
        onSelect: () => onRemoveSocket?.(socket.id),
      },
    ]);
  }, [disabled, onRemoveSocket, onRenameSocket, onSelectSocket, openFromEvent]);

  const openAddMenu = useCallback((event) => {
    if (disabled) return;
    const parentId = selected?.id || null;
    const rect = event.currentTarget.getBoundingClientRect();
    const items = characterConstruction
      ? [
        {
          id: 'add-static-mesh',
          label: 'Static Mesh',
          onSelect: () => {
            const actor = session?.placeUnassignedMesh?.({ skeletal: false, parentId });
            if (actor) revealParent(parentId);
            setQuery('');
          },
        },
        {
          id: 'add-skeletal-mesh',
          label: 'Skeletal Mesh',
          onSelect: () => {
            const actor = session?.placeUnassignedMesh?.({ skeletal: true, parentId });
            if (actor) revealParent(parentId);
            setQuery('');
          },
        },
      ]
      : [
        {
          id: 'add-shape',
          label: 'Shape',
          submenu: ownedMapPrimitiveTools().map((tool) => ({
            id: tool.id,
            label: tool.label,
            onSelect: () => {
              const actor = session?.placePrimitive(tool.primitive, { parentId });
              if (actor) revealParent(parentId);
              setQuery('');
            },
          })),
        },
      ];
    if (onAddSocket) {
      items.push({
        id: 'add-socket',
        label: 'Socket',
        onSelect: () => {
          onAddSocket(parentId);
          revealParent(parentId);
          setQuery('');
        },
      });
    }
    openContextMenu({
      clientX: rect.left,
      clientY: rect.bottom,
      items,
    });
  }, [
    disabled,
    characterConstruction,
    onAddSocket,
    openContextMenu,
    revealParent,
    selected?.id,
    session,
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
      onSocketDragOver,
      onSocketDragLeave,
      onSocketDrop,
      dropTarget,
      collapsed,
      disabled,
      visibleIds,
      searching: Boolean(query.trim()),
      sockets,
      selectedSocketId,
      onSelectSocket,
      onRenameSocket,
      onSocketContextMenu: openSocketMenu,
      query,
    }, rows);
  }

  return (
    <div className="bb-owned-map-hierarchy" onContextMenu={openPaneMenu}>
      <div className="bb-owned-map-hierarchy__head">
        <HierarchyToolbar
          disabled={disabled}
          addTitle={characterConstruction
            ? `Add a mesh or socket under the selection or at the ${rootLabel} root`
            : `Add a shape${onAddSocket ? ' or socket' : ''} under the selection or at the ${rootLabel} root`}
          onAdd={openAddMenu}
          groupLabel="Folder"
          groupTitle="Add a folder under the selection or at the root"
          onGroup={() => { void promptFolder(selected?.id || null); }}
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
          helpId="ownedMap.hierarchySearch"
        />
      </div>
      <div className="bb-owned-map-hierarchy__tree">
        {rows.length ? rows : <p className="bb-muted bb-owned-map-hierarchy__empty">No actors yet. Drop a mesh, prefab, or FX, or use Add.</p>}
      </div>
    </div>
  );
}
