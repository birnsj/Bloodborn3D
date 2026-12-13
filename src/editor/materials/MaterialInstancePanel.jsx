import { helpProps } from '../../ui/hoverHelp/helpProps.js';

function fieldLabel(key) {
  return key
    .replace(/MapId$/, ' map')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

function formatValue(value) {
  if (value === undefined) return 'default';
  if (value === null || value === '') return 'none';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(3);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Shown above the property form when the open material is an instance. Lists what the instance
 * overrides, with the parent's value and a reset for each; everything not listed follows the parent.
 * Control-level help only: no hover cards on the panel itself.
 *
 * @param {{ instance: object, onOpenParent?: (id: string) => void, disabled?: boolean }} props
 */
export function MaterialInstancePanel({ instance, onOpenParent, disabled = false }) {
  if (!instance) return null;
  const { parent, parentId, problem, overrides } = instance;
  return (
    <div className="bb-material-instance">
      <div className="bb-field-row bb-material-instance__head">
        <span>
          Instance of
          {' '}
          <strong>{parent?.name || parentId}</strong>
        </span>
        {onOpenParent && parent ? (
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={() => onOpenParent(parentId)}
            {...helpProps('materials.instance.openParent')}
          >
            Open parent
          </button>
        ) : null}
      </div>
      {problem ? <p className="bb-material-instance__problem">{problem.message}</p> : null}
      <p className="bb-muted">
        Fields not listed below follow the parent. Editing a field below or in the form creates an override.
      </p>
      {overrides.length === 0 ? (
        <p className="bb-muted">No overrides yet.</p>
      ) : (
        <ul className="bb-material-instance__list">
          {overrides.map(({ key, value, parentValue }) => (
            <li key={key} className="bb-material-instance__row">
              <span className="bb-material-instance__name">{fieldLabel(key)}</span>
              <span className="bb-material-instance__values">
                {formatValue(value)}
                {' '}
                <span className="bb-muted">
                  (parent:
                  {' '}
                  {formatValue(parentValue)}
                  )
                </span>
              </span>
              <button
                type="button"
                className="bb-btn"
                disabled={disabled}
                onClick={() => instance.resetOverride(key)}
                {...helpProps('materials.instance.resetField')}
              >
                Reset
              </button>
            </li>
          ))}
        </ul>
      )}
      {overrides.length > 0 ? (
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => instance.resetAll()}
          {...helpProps('materials.instance.resetAll')}
        >
          Reset all to parent
        </button>
      ) : null}
    </div>
  );
}
