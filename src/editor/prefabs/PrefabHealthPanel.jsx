import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';

function NumberField({ label, value, onChange, disabled, step = 1 }) {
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

export function PrefabHealthPanel({ health, disabled, onChange }) {
  if (!health) return null;
  const patch = (partial) => {
    onChange?.({ ...health, ...partial });
  };
  return (
    <div className="bb-prefab-editor__health">
      <FlagField
        label="Enabled"
        checked={health.enabled}
        disabled={disabled}
        onChange={(enabled) => patch({ enabled })}
      />
      <NumberField
        label="Health"
        value={health.health}
        disabled={disabled}
        onChange={(nextHealth) => patch({ health: nextHealth })}
      />
      <FlagField
        label="Invulnerable"
        checked={health.invulnerable}
        disabled={disabled}
        onChange={(invulnerable) => patch({ invulnerable })}
      />
      <FlagField
        label="Regeneration Enabled"
        checked={health.regenerationEnabled}
        disabled={disabled}
        onChange={(regenerationEnabled) => patch({ regenerationEnabled })}
      />
      <NumberField
        label="Regeneration Rate"
        value={health.regenerationRate}
        disabled={disabled}
        step={0.1}
        onChange={(regenerationRate) => patch({ regenerationRate })}
      />
      <NumberField
        label="Regeneration Delay"
        value={health.regenerationDelay}
        disabled={disabled}
        step={0.1}
        onChange={(regenerationDelay) => patch({ regenerationDelay })}
      />
    </div>
  );
}
