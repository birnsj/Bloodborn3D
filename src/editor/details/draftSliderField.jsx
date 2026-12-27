import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SettingSliderNumber } from './worldSettingSlider.jsx';

/**
 * Slider row for a draft or asset number: slider, value, Undo, Copy, and Lock.
 * Use this when the field already has a usable minimum and maximum.
 */
export function DraftSliderField({
  label,
  fieldKey,
  value,
  min,
  max,
  sliderMax,
  numberMin,
  numberMax,
  limitMin,
  limitMax,
  step,
  disabled,
  helpId,
  className = 'bb-field bb-field--slider',
  labelClassName = 'bb-field__label',
  onChange,
  onBegin,
  onCommit,
  onCancel,
}) {
  return (
    <div className={className} {...(helpId ? helpProps(helpId) : {})}>
      <span className={labelClassName}>{label}</span>
      <SettingSliderNumber
        fieldKey={fieldKey || label}
        label={label}
        value={Number.isFinite(Number(value)) ? Number(value) : 0}
        min={min}
        max={max}
        sliderMax={sliderMax}
        numberMin={numberMin}
        numberMax={numberMax}
        limitMin={limitMin}
        limitMax={limitMax}
        step={step}
        disabled={disabled}
        onBegin={onBegin}
        onLive={onChange}
        onCommit={onCommit}
        onCancel={onCancel}
        onUndo={(previous) => {
          onBegin?.();
          onChange?.(previous);
          onCommit?.();
        }}
      />
    </div>
  );
}
