import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { AxisInputs } from './scrubFields.jsx';
import { normalizeHex } from './detailsUtils.js';
import { canConvertActorToConvex } from '../../rules/convexBrushRules.js';

export function BrushDetailsSection({
  brush,
  selectedActor,
  world,
  disabled,
  gridSize,
  updateSelectedBrush,
  convertSelectedToConvexBrush,
}) {
  return (
    <Collapsible title="Brush" storageKey="details.brush">
      <label className="bb-field" {...helpProps('details.brush.operation')}>
        <span className="bb-field__label">Operation</span>
        <select
          className="bb-input"
          value={brush.operation === 'subtract' ? 'subtract' : 'add'}
          disabled={disabled}
          onChange={(e) => updateSelectedBrush({ operation: e.target.value })}
        >
          <option value="add">Add (solid)</option>
          <option value="subtract">Subtract (cutter)</option>
        </select>
      </label>
      <div className="bb-field-caption">Dimensions</div>
      <AxisInputs
        values={brush.size}
        step={gridSize}
        disabled={disabled}
        helpId="details.brush.size"
        onChange={(partial) => updateSelectedBrush({ size: partial })}
      />
      <label className="bb-field" {...helpProps('details.brush.color')}>
        <span className="bb-field__label">Fallback Color</span>
        <input
          className="bb-input"
          type="color"
          value={normalizeHex(brush.color)}
          disabled={disabled}
          onChange={(e) => updateSelectedBrush({ color: e.target.value })}
        />
      </label>
      <label className="bb-field" {...helpProps('details.collision.collidable')}>
        <span className="bb-field__label">Collidable</span>
        <input
          type="checkbox"
          checked={brush.operation !== 'subtract' && brush.collidable !== false}
          disabled={disabled || brush.operation === 'subtract'}
          onChange={(e) => updateSelectedBrush({ collidable: e.target.checked })}
        />
      </label>
      {brush.operation === 'subtract' && (
        <p className="bb-muted">
          Subtractive brushes carve overlapping additive solids. They never generate
          colliders and are hidden in Play mode.
        </p>
      )}
      {brush.operation !== 'subtract' && (() => {
        const eligibility = canConvertActorToConvex(selectedActor, world);
        return (
          <div
            className="bb-details-actions"
            style={{ marginTop: '0.75rem' }}
            data-bb-tutorial="details.convertConvex"
          >
            <button
              type="button"
              className="bb-btn"
              disabled={disabled || !eligibility.ok}
              title={eligibility.ok ? 'Convert to editable ConvexBrush' : eligibility.message}
              onClick={() => convertSelectedToConvexBrush()}
              {...helpProps(
                'details.convex.convert',
                disabled
                  ? 'Unavailable during Play mode.'
                  : (!eligibility.ok ? eligibility.message : null),
              )}
            >
              Convert to Convex Brush
            </button>
            {!eligibility.ok && (
              <p className="bb-muted">{eligibility.message}</p>
            )}
            {eligibility.ok && (
              <p className="bb-muted">
                Creates an editable convex brush. Parametric size, openings, and miters
                are baked. Undo restores the original Brush.
              </p>
            )}
          </div>
        );
      })()}
    </Collapsible>
  );
}
