import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SettingSliderNumber } from '../details/worldSettingSlider.jsx';

/**
 * Whole-number parameter, the editor-wide scrub field: drag sideways to change it, click to type.
 * Changes apply as you go (the recipe is cheap to redraw); values are rounded and kept in min..max.
 */
export function NumberField({
  label, value, onChange, min = 1, max = 99999, suffix = '', disabled = false, help = null,
}) {
  return (
    <label className="bb-ie-field" {...(help ? helpProps(help) : {})}>
      <span>{label}</span>
      <ScrubNumberInput
        value={value}
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        aria-label={label}
        onChange={(n) => {
          const next = Math.round(n);
          if (next !== value) onChange(next);
        }}
      />
      {suffix ? <em>{suffix}</em> : null}
    </label>
  );
}

/** -100..100 parameter as a slider row; double-click the label to reset it to 0. */
export function AdjustField({ label, value, onChange, help }) {
  return (
    <div className="bb-ie-field bb-ie-field--slider" {...(help ? helpProps(help) : {})}>
      <span
        className="bb-ie-field__reset"
        onDoubleClick={() => onChange(0)}
        title="Double-click to reset"
      >
        {label}
      </span>
      <SettingSliderNumber
        fieldKey={`imageEdit.${label}`}
        label={label}
        value={value}
        min={-100}
        max={100}
        step={1}
        onLive={(n) => onChange(Math.round(n))}
        onUndo={(previous) => onChange(Math.round(previous))}
      />
    </div>
  );
}
