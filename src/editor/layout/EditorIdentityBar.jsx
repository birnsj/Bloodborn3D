import { editorIdentity } from './editorIdentity.js';

/**
 * Compact icon + title for an editor. Works windows that have a right-hand
 * details panel put this bar at the top of that panel; editors without one
 * keep it at the top of the panel.
 */
export function EditorIdentityBar({ editorId }) {
  const identity = editorIdentity(editorId);
  if (!identity) return null;
  const { title, Icon, color } = identity;
  return (
    <div className="bb-editor-identity" data-bb-editor-identity={editorId}>
      <span className="bb-editor-identity__icon" style={color ? { color } : undefined} aria-hidden="true">
        <Icon />
      </span>
      <span className="bb-editor-identity__title">{title}</span>
    </div>
  );
}
