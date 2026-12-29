/**
 * Compact icon action bar used by Materials and the other floating editors.
 * Each button keeps its name as a title and accessible label.
 * Shared order: Save, Save As, Undo, Redo, Cancel, then New, Duplicate, and the rest.
 */
export function EditorActionBar({
  label = 'Editor actions',
  className = '',
  groups = [],
}) {
  return (
    <div className={`bb-editor-actions${className ? ` ${className}` : ''}`} role="toolbar" aria-label={label}>
      {groups.map((group) => (
        <div
          key={group.label}
          className="bb-editor-actions__group"
          role="group"
          aria-label={group.label}
        >
          {(group.actions || []).filter(Boolean).map((action) => (
            <button
              key={action.label}
              type="button"
              className={`bb-btn bb-btn--icon${action.primary ? ' bb-btn--primary' : ''}${action.large ? ' bb-btn--material-lg' : ''}`}
              disabled={Boolean(action.disabled)}
              title={action.title || action.label}
              aria-label={action.label}
              onClick={action.onClick}
              {...(action.help || {})}
            >
              {action.icon}
            </button>
          ))}
          {group.trailing || null}
        </div>
      ))}
    </div>
  );
}
