import { COLLISION_SHAPE_IDS } from '../../characters/playerPawnHierarchy.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * Shared collision shape parameter fields (Details / Hierarchy).
 * Values are editor units.
 */
export function CollisionShapeFields({
  shape = null,
  disabled = false,
  onChange,
}) {
  if (!shape) {
    return <p className="bb-muted">No collision shape.</p>;
  }

  const patch = (partial) => onChange?.(partial);

  return (
    <>
      <label className="bb-field" {...helpProps('characters.collision.shape')}>
        <span className="bb-field-caption">Shape</span>
        <select
          className="bb-input"
          disabled={disabled}
          value={shape.shape || 'capsule'}
          onChange={(e) => patch({ shape: e.target.value })}
        >
          {COLLISION_SHAPE_IDS.map((id) => (
            <option key={id} value={id}>
              {id.charAt(0).toUpperCase() + id.slice(1)}
            </option>
          ))}
        </select>
      </label>
      {shape.shape !== 'sphere' && (
        <label className="bb-field" {...helpProps('characters.collision.height')}>
          <span className="bb-field-caption">Height (eu)</span>
          <input
            className="bb-input"
            type="number"
            step={10}
            min={10}
            disabled={disabled}
            value={shape.height ?? 160}
            onChange={(e) => patch({ height: Number(e.target.value) })}
          />
        </label>
      )}
      {shape.shape !== 'box' && (
        <label className="bb-field" {...helpProps('characters.collision.radius')}>
          <span className="bb-field-caption">Radius (eu)</span>
          <input
            className="bb-input"
            type="number"
            step={5}
            min={5}
            disabled={disabled}
            value={shape.radius ?? 30}
            onChange={(e) => patch({ radius: Number(e.target.value) })}
          />
        </label>
      )}
      {shape.shape === 'box' && (
        <>
          <label className="bb-field" {...helpProps('characters.collision.width')}>
            <span className="bb-field-caption">Width (eu)</span>
            <input
              className="bb-input"
              type="number"
              step={10}
              min={10}
              disabled={disabled}
              value={shape.width ?? 60}
              onChange={(e) => patch({ width: Number(e.target.value) })}
            />
          </label>
          <label className="bb-field" {...helpProps('characters.collision.depth')}>
            <span className="bb-field-caption">Depth (eu)</span>
            <input
              className="bb-input"
              type="number"
              step={10}
              min={10}
              disabled={disabled}
              value={shape.depth ?? 60}
              onChange={(e) => patch({ depth: Number(e.target.value) })}
            />
          </label>
        </>
      )}
      <label className="bb-field">
        <span className="bb-field-caption">Local position (eu)</span>
        <div className="bb-axis-row">
          {['x', 'y', 'z'].map((axis) => (
            <input
              key={axis}
              className="bb-input"
              type="number"
              step={10}
              disabled={disabled}
              value={shape.position?.[axis] ?? 0}
              aria-label={`Collision ${axis}`}
              onChange={(e) => patch({
                position: { ...(shape.position || {}), [axis]: Number(e.target.value) },
              })}
            />
          ))}
        </div>
      </label>
    </>
  );
}
