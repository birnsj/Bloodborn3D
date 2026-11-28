export function FolderTree({
  nodes, currentFolder, expandedPaths, viewMode, onOpen, onToggle, onContextMenu,
}) {
  return (
    <ul className="bb-project-art__tree">
      <li>
        <div className="bb-project-art__tree-row">
          <span className="bb-project-art__tree-twist is-spacer" />
          <button
            type="button"
            className={`bb-project-art__tree-node${
              viewMode === 'folder' && currentFolder === '' ? ' is-active' : ''
            }`}
            onClick={() => onOpen('')}
            onContextMenu={(e) => onContextMenu?.(e, { path: '', name: 'Project Art' })}
          >
            <span className="bb-project-art__tree-label">Project Art</span>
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
        />
      ))}
    </ul>
  );
}

function TreeNode({
  node, depth, currentFolder, expandedPaths, viewMode, onOpen, onToggle, onContextMenu,
}) {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const expanded = Boolean(expandedPaths[node.path]) || currentFolder === node.path
    || String(currentFolder || '').startsWith(`${node.path}/`);
  const active = viewMode === 'folder' && currentFolder === node.path;

  return (
    <li style={{ paddingLeft: depth ? 10 : 0 }}>
      <div className="bb-project-art__tree-row">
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
          <span className="bb-project-art__tree-label">{node.name}</span>
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--ghost bb-project-art__tree-more"
          aria-label="Folder actions"
          onClick={(e) => onContextMenu?.(e, node)}
        >
          ⋯
        </button>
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
            />
          ))}
        </ul>
      )}
    </li>
  );
}
