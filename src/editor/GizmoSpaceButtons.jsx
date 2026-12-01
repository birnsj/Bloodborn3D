import { useEditor } from './EditorContext.jsx';
import { IconGizmoLocal, IconGizmoWorld } from '../ui/icons.jsx';
import { helpProps } from '../ui/hoverHelp/helpProps.js';

/**
 * World / Local gizmo-space toggle — same shared `gizmoSpace` as the Level viewport.
 * Icon buttons with titles; used on Level toolbar and Measuring Rig bar.
 */
export function GizmoSpaceButtons({
  className = 'bb-seg',
  disabled = false,
  disabledReason = null,
}) {
  const { gizmoSpace, setGizmoSpace } = useEditor();

  return (
    <div className={className} role="group" aria-label="Gizmo space">
      <button
        type="button"
        className={`bb-btn bb-btn--icon${gizmoSpace === 'world' && !disabled ? ' bb-btn--active' : ''}`}
        disabled={disabled}
        title="World space — gizmo axes align to the world"
        aria-label="World space"
        aria-pressed={gizmoSpace === 'world'}
        onClick={() => setGizmoSpace('world')}
        {...helpProps('toolbar.gizmoSpace', disabledReason)}
      >
        <IconGizmoWorld />
      </button>
      <button
        type="button"
        className={`bb-btn bb-btn--icon${gizmoSpace === 'local' && !disabled ? ' bb-btn--active' : ''}`}
        disabled={disabled}
        title="Local space — gizmo axes follow the selected object"
        aria-label="Local space"
        aria-pressed={gizmoSpace === 'local'}
        onClick={() => setGizmoSpace('local')}
        {...helpProps('toolbar.gizmoSpace', disabledReason)}
      >
        <IconGizmoLocal />
      </button>
    </div>
  );
}
