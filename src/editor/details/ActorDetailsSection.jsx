import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

function componentChips(actor) {
  const chips = ['Transform'];
  const brush = actor.getComponent('Brush');
  const convexBrush = actor.getComponent('ConvexBrush');
  if (actor.getComponent('Cell')) chips.push('Folder');
  if (brush) chips.push('Brush', 'Collider (Box)');
  if (convexBrush) chips.push('ConvexBrush', 'Collider (Convex Hull)');
  if (actor.getComponent('ModularPiece')) chips.push('ModularPiece', 'Collider (Convex Hull)');
  if (actor.getComponent('Ramp')) chips.push('Ramp', 'Collider (Slope)');
  if (actor.getComponent('Stair')) chips.push('Stairs', 'Collider (Steps)');
  if (actor.getComponent('Light')) chips.push('Light');
  if (actor.getComponent('StaticMesh')) chips.push('StaticMesh');
  if (actor.getComponent('PlayerSpawn')) chips.push('PlayerSpawn');
  return chips;
}

/** Name, id, Duplicate / Delete, and component chips. Collapse All hides this section too. */
export function ActorDetailsSection({
  actor,
  disabled,
  renameSelected,
  duplicateSelected,
  deleteSelected,
}) {
  return (
    <Collapsible title="Actor" storageKey="details.actor">
      <div className="bb-details-identity">
        <input
          className="bb-input"
          value={actor.name}
          disabled={disabled}
          onChange={(e) => renameSelected(e.target.value)}
        />
        <p className="bb-details-id">{actor.id}</p>
        <div className="bb-details-actions">
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => duplicateSelected()}
            {...helpProps('details.duplicate', disabled ? 'Unavailable during Play mode.' : null)}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => deleteSelected()}
            {...helpProps('details.delete', disabled ? 'Unavailable during Play mode.' : null)}
          >
            Delete
          </button>
        </div>
      </div>
      <div className="bb-component-list">
        {componentChips(actor).map((label) => <span key={label}>{label}</span>)}
      </div>
    </Collapsible>
  );
}
