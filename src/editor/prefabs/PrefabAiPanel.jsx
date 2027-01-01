import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { DEFAULT_ENEMY_AI } from '../../prefabs/enemyPrefab.js';

function NumberField({
  label,
  value,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
  disabled,
  step = 1,
  min = 0,
  max,
}) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">{label}</span>
      <ScrubNumberInput
        step={step}
        min={min}
        max={max}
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

export function PrefabAiPanel({
  enemy,
  disabled,
  onChange,
  onCommit,
  onGestureStart,
  onCancel,
}) {
  if (!enemy) return null;
  const patch = (partial) => onChange?.({ ...enemy, ...partial });
  const numberProps = {
    disabled,
    onCommit: onCommit ? () => onCommit() : undefined,
    onGestureStart,
    onCancel,
  };
  return (
    <div className="bb-prefab-editor__ai">
      <NumberField
        label="Accuracy"
        value={enemy.accuracy ?? DEFAULT_ENEMY_AI.accuracy}
        max={100}
        onChange={(accuracy) => patch({ accuracy })}
        {...numberProps}
      />
      <NumberField
        label="Movement Speed Multiplier"
        value={enemy.movementSpeedMultiplier ?? DEFAULT_ENEMY_AI.movementSpeedMultiplier}
        step={0.1}
        onChange={(movementSpeedMultiplier) => patch({ movementSpeedMultiplier })}
        {...numberProps}
      />
      <NumberField
        label="Reaction Time"
        value={enemy.reactionTime ?? DEFAULT_ENEMY_AI.reactionTime}
        step={0.1}
        onChange={(reactionTime) => patch({ reactionTime })}
        {...numberProps}
      />
      <NumberField
        label="Fire Interval"
        value={enemy.fireInterval ?? DEFAULT_ENEMY_AI.fireInterval}
        step={0.1}
        onChange={(fireInterval) => patch({ fireInterval })}
        {...numberProps}
      />
      <NumberField
        label="Detection Range"
        value={enemy.detectionRange ?? DEFAULT_ENEMY_AI.detectionRange}
        step={10}
        onChange={(detectionRange) => patch({ detectionRange })}
        {...numberProps}
      />
      <NumberField
        label="Stop Distance"
        value={enemy.stopDistance ?? DEFAULT_ENEMY_AI.stopDistance}
        step={10}
        onChange={(stopDistance) => patch({ stopDistance })}
        {...numberProps}
      />
    </div>
  );
}
