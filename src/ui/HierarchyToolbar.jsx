/**
 * Shared left-hierarchy toolbar: Add, Folder or Category, then Collapse / Expand All.
 */
export function HierarchyToolbar({
  disabled = false,
  addTitle,
  onAdd,
  groupLabel,
  groupTitle,
  onGroup,
  allCollapsed = false,
  onToggleCollapse,
}) {
  return (
    <div className="bb-hierarchy-toolbar">
      <button
        type="button"
        className="bb-btn bb-btn--ghost"
        disabled={disabled}
        title={addTitle}
        aria-haspopup="menu"
        onClick={onAdd}
      >
        Add
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--ghost"
        disabled={disabled}
        title={groupTitle}
        onClick={onGroup}
      >
        {groupLabel}
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--ghost"
        disabled={disabled}
        title={allCollapsed ? 'Expand root only' : 'Collapse all sections'}
        onClick={onToggleCollapse}
      >
        {allCollapsed ? 'Expand All' : 'Collapse All'}
      </button>
    </div>
  );
}
