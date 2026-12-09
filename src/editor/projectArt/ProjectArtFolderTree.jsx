/**
 * Project Art folder tree. Rows are also drop targets for gallery images (`onItems*`): local images
 * move into that folder; Google Drive images copy into Project Art there. Same idea as dropping an
 * Asset Viewer tile on a Content Browser folder. Gallery folder tiles use the same drop handlers.
 */
import { IconFolder } from '../../ui/icons.jsx';

function dropProps(path, { onItemsDragOver, onItemsDragLeave, onItemsDrop }) {
  if (!onItemsDrop) return {};
  return {
    onDragOver: (e) => onItemsDragOver?.(e, path),
    onDragLeave: (e) => onItemsDragLeave?.(e, path),
    onDrop: (e) => onItemsDrop(e, path),
  };
}

export function FolderTree({
  nodes, currentFolder, expandedPaths, viewMode, onOpen, onToggle, onContextMenu,
  rootCount = 0,
  dropTarget = null, onItemsDragOver, onItemsDragLeave, onItemsDrop,
}) {
  const drop = { dropTarget, onItemsDragOver, onItemsDragLeave, onItemsDrop };
  return (
    <ul className="bb-project-art__tree">
      <li>
        <div
          className={`bb-project-art__tree-row${dropTarget === '' ? ' is-drop-target' : ''}`}
          {...dropProps('', drop)}
        >
          <span className="bb-project-art__tree-twist is-spacer" />
          <button
            type="button"
            className={`bb-project-art__tree-node${
              viewMode === 'folder' && currentFolder === '' ? ' is-active' : ''
            }`}
            onClick={() => onOpen('')}
            onContextMenu={(e) => onContextMenu?.(e, { path: '', name: 'Project Art' })}
          >
            <span className="bb-project-art__folder-icon" aria-hidden>
              <IconFolder width={20} height={20} />
            </span>
            <span className="bb-project-art__tree-label">Project Art</span>
            <span className="bb-content-folder__count">{Number(rootCount) || 0}</span>
          </button>
        </div>
      </li>
      {(nodes || []).map((node) => (
        <TreeNode
          key={node.path}
          node={node}
          depth={0}
          currentFolder={currentFolder}
          expandedPaths={expandedPaths}
          viewMode={viewMode}
          onOpen={onOpen}
          onToggle={onToggle}
          onContextMenu={onContextMenu}
          drop={drop}
        />
      ))}
    </ul>
  );
}

function TreeNode({
  node, depth, currentFolder, expandedPaths, viewMode, onOpen, onToggle, onContextMenu, drop,
}) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const expanded = Boolean(expandedPaths[node.path]) || currentFolder === node.path
    || String(currentFolder || '').startsWith(`${node.path}/`);
  const active = viewMode === 'folder' && currentFolder === node.path;

  return (
    <li style={{ paddingLeft: depth ? 10 : 0 }}>
      <div
        className={`bb-project-art__tree-row${drop.dropTarget === node.path ? ' is-drop-target' : ''}`}
        {...dropProps(node.path, drop)}
      >
        {hasChildren ? (
          <button
            type="button"
            className="bb-project-art__tree-twist"
            aria-label={expanded ? 'Collapse' : 'Expand'}
            onClick={() => onToggle(node.path)}
          >
            {expanded ? '▾' : '▸'}
          </button>
        ) : (
          <span className="bb-project-art__tree-twist is-spacer" />
        )}
        <button
          type="button"
          className={`bb-project-art__tree-node${active ? ' is-active' : ''}`}
          onClick={() => onOpen(node.path)}
          onContextMenu={(e) => onContextMenu?.(e, node)}
        >
          <span className="bb-project-art__folder-icon" aria-hidden>
            <IconFolder width={20} height={20} />
          </span>
          <span className="bb-project-art__tree-label">{node.name}</span>
          <span className="bb-content-folder__count">{Number(node.count) || 0}</span>
        </button>
        {onContextMenu ? (
          <button
            type="button"
            className="bb-btn bb-btn--ghost bb-project-art__tree-more"
            aria-label="Folder actions"
            onClick={(e) => onContextMenu(e, node)}
          >
            ⋯
          </button>
        ) : null}
      </div>
      {hasChildren && expanded && (
        <ul className="bb-project-art__tree">
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              currentFolder={currentFolder}
              expandedPaths={expandedPaths}
              viewMode={viewMode}
              onOpen={onOpen}
              onToggle={onToggle}
              onContextMenu={onContextMenu}
              drop={drop}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
