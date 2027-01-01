import { COLLISION_SHAPE_IDS } from '../../characters/playerPawnHierarchy.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

/**
 * Shared collision shape parameter fields (Details / Hierarchy).
 * Values are editor units.
 */
export function CollisionShapeFields({
  shape = null,
  disabled = false,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
  onActivate = null,
}) {
  if (!shape) {
    return <p className="bb-muted">No collision shape.</p>;
  }

  const patch = (partial) => onChange?.(partial);
  const commit = () => onCommit?.();
  const begin = () => onGestureStart?.();
  const cancel = () => onCancel?.();

  return (
    <div
      onFocusCapture={() => onActivate?.()}
      onPointerDown={() => onActivate?.()}
    >
      <label className="bb-field" {...helpProps('characters.collision.shape')}>
        <span className="bb-field-caption">Shape</span>
        <select
          className="bb-input"
          disabled={disabled}
          value={shape.shape || 'capsule'}
          onChange={(e) => {
            begin();
            patch({ shape: e.target.value });
            commit();
          }}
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
          <ScrubNumberInput
            className="bb-input"
            step={10}
            min={10}
            disabled={disabled}
            value={shape.height ?? 160}
            onChange={(v) => patch({ height: v })}
            onCommit={commit}
            onGestureStart={begin}
            onCancel={cancel}
          />
        </label>
      )}
      {shape.shape !== 'box' && (
        <label className="bb-field" {...helpProps('characters.collision.radius')}>
          <span className="bb-field-caption">Radius (eu)</span>
          <ScrubNumberInput
            className="bb-input"
            step={5}
            min={5}
            disabled={disabled}
            value={shape.radius ?? 30}
            onChange={(v) => patch({ radius: v })}
            onCommit={commit}
            onGestureStart={begin}
            onCancel={cancel}
          />
        </label>
      )}
      {shape.shape === 'box' && (
        <>
          <label className="bb-field" {...helpProps('characters.collision.width')}>
            <span className="bb-field-caption">Width (eu)</span>
            <ScrubNumberInput
              className="bb-input"
              step={10}
              min={10}
              disabled={disabled}
              value={shape.width ?? 60}
              onChange={(v) => patch({ width: v })}
              onCommit={commit}
              onGestureStart={begin}
              onCancel={cancel}
            />
          </label>
          <label className="bb-field" {...helpProps('characters.collision.depth')}>
            <span className="bb-field-caption">Depth (eu)</span>
            <ScrubNumberInput
              className="bb-input"
              step={10}
              min={10}
              disabled={disabled}
              value={shape.depth ?? 60}
              onChange={(v) => patch({ depth: v })}
              onCommit={commit}
              onGestureStart={begin}
              onCancel={cancel}
            />
          </label>
        </>
      )}
      <label className="bb-field">
        <span className="bb-field-caption">Local position (eu)</span>
        <div className="bb-axis-row">
          {['x', 'y', 'z'].map((axis) => (
            <ScrubNumberInput
              key={axis}
              className="bb-input"
              step={10}
              disabled={disabled}
              value={shape.position?.[axis] ?? 0}
              aria-label={`Collision ${axis}`}
              onChange={(v) => patch({
                position: { ...(shape.position || {}), [axis]: v },
              })}
              onCommit={commit}
              onGestureStart={begin}
              onCancel={cancel}
            />
          ))}
        </div>
      </label>
    </div>
  );
}
