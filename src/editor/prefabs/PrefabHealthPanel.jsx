function NumberField({ label, value, onChange, disabled, step = 1 }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <input
        className="bb-input"
        type="number"
        step={step}
        min={0}
        disabled={disabled}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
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

export function PrefabHealthPanel({ health, disabled, onChange, onRemove }) {
  if (!health) return null;
  const patch = (partial) => {
    const next = { ...health, ...partial };
    if (Number(next.startingHealth) > Number(next.maximumHealth)) {
      next.startingHealth = next.maximumHealth;
    }
    onChange?.(next);
  };
  return (
    <div className="bb-prefab-editor__health">
      <div className="bb-prefab-editor__section-title">Health</div>
      <NumberField
        label="Maximum Health"
        value={health.maximumHealth}
        disabled={disabled}
        onChange={(maximumHealth) => patch({ maximumHealth })}
      />
      <NumberField
        label="Starting Health"
        value={health.startingHealth}
        disabled={disabled}
        onChange={(startingHealth) => patch({ startingHealth })}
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
      {onRemove ? (
        <button type="button" className="bb-btn" disabled={disabled} onClick={onRemove}>
          Remove Health
        </button>
      ) : null}
    </div>
  );
}
