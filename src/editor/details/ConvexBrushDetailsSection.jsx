import { Collapsible } from '../../ui/Collapsible.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { normalizeHex } from './detailsUtils.js';
import { describeConvexBrush, listCutterConvexConflicts } from '../../rules/convexBrushRules.js';

export function ConvexBrushDetailsSection({
  convexBrush,
  selectedActor,
  world,
  disabled,
  updateSelectedConvexBrush,
}) {
  const info = describeConvexBrush(selectedActor);
  const conflicts = listCutterConvexConflicts(world)
    .filter((c) => c.convexId === selectedActor.id);
  return (
    <Collapsible title="Convex Brush" storageKey="details.convexBrush" defaultOpen>
      <div {...tutorialProps('details.convexBrush')}>
      {!info?.valid && (
        <p className="bb-muted">
          Invalid geometry
          {info?.error?.code ? ` (${info.error.code})` : ''}:
          {' '}
          {info?.message || 'disabled'}
        </p>
      )}
      {info?.valid && (
        <p className="bb-muted">
          {info.vertices} verts · {info.faces} faces · volume {info.volume.toFixed(1)} eu³
          {info.provenance ? ` · from ${info.provenance}` : ''}
        </p>
      )}
      <label className="bb-field">
        <span className="bb-field__label">Fallback Color</span>
        <input
          className="bb-input"
          type="color"
          value={normalizeHex(convexBrush.color)}
          disabled={disabled}
          onChange={(e) => updateSelectedConvexBrush({ color: e.target.value })}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Collidable</span>
        <input
          type="checkbox"
          checked={convexBrush.collidable !== false}
          disabled={disabled}
          onChange={(e) => updateSelectedConvexBrush({ collidable: e.target.checked })}
        />
      </label>
      {conflicts.length > 0 && (
        <p className="bb-muted">
          Warning: {conflicts.length} subtractive cutter(s) overlap this ConvexBrush.
          Cutters do not carve ConvexBrush geometry.
        </p>
      )}
      <p className="bb-muted">
        Use Face / Edge / Vertex tools to edit. Extrude and Clip are below when a face
        is selected (or start Clip from selected brushes).
      </p>
      </div>
    </Collapsible>
  );
}
