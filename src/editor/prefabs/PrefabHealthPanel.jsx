import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

function NumberField({
  label,
  value,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
  disabled,
  step = 1,
}) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <ScrubNumberInput
        step={step}
        min={0}
        disabled={disabled}
        value={value}
        aria-label={label}
        onChange={onChange}
        onCommit={onCommit}
        onGestureStart={onGestureStart}
        onCancel={onCancel}
      />
    </label>
  );
}

function FlagField({ label, checked, onChange, disabled }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <input
        type="checkbox"
        disabled={disabled}
        checked={Boolean(checked)}
        aria-label={label}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

export function PrefabHealthPanel({
  health,
  disabled,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
}) {
  if (!health) return null;
  const patch = (partial) => {
    onChange?.({ ...health, ...partial });
  };
  const commitPatch = (partial) => {
    const next = { ...health, ...partial };
    if (onCommit) onCommit(next);
    else onChange?.(next);
  };
  const numberProps = {
    disabled,
    onCommit: onCommit ? () => onCommit() : undefined,
    onGestureStart,
    onCancel,
  };
  return (
    <div className="bb-prefab-editor__health">
      <FlagField
        label="Enabled"
        checked={health.enabled}
        disabled={disabled}
        onChange={(enabled) => commitPatch({ enabled })}
      />
      <NumberField
        label="Health"
        value={health.health}
        onChange={(nextHealth) => patch({ health: nextHealth })}
        {...numberProps}
      />
      <FlagField
        label="Invulnerable"
        checked={health.invulnerable}
        disabled={disabled}
        onChange={(invulnerable) => commitPatch({ invulnerable })}
      />
      <FlagField
        label="Regeneration Enabled"
        checked={health.regenerationEnabled}
        disabled={disabled}
        onChange={(regenerationEnabled) => commitPatch({ regenerationEnabled })}
      />
      <NumberField
        label="Regeneration Rate"
        value={health.regenerationRate}
        step={0.1}
        onChange={(regenerationRate) => patch({ regenerationRate })}
        {...numberProps}
      />
      <NumberField
        label="Regeneration Delay"
        value={health.regenerationDelay}
        step={0.1}
        onChange={(regenerationDelay) => patch({ regenerationDelay })}
        {...numberProps}
      />
    </div>
  );
}
