import { useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/** Whole-number field: applies on Enter or blur, Escape reverts. */
export function NumberField({
  label, value, onCommit, min = 1, max = 99999, suffix = '', disabled = false, help = null,
}) {
  // `draft` only exists while typing; otherwise the field shows the live value.
  const [draft, setDraft] = useState(null);
  const text = draft ?? String(value);
  const commit = () => {
    const n = Math.round(Number(text));
    setDraft(null);
    if (Number.isFinite(n) && text.trim() !== '' && n !== value) onCommit(Math.min(max, Math.max(min, n)));
  };
  return (
    <label className="bb-ie-field" {...(help ? helpProps(help) : {})}>
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={text}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.stopPropagation();
            setDraft(null);
            e.currentTarget.blur();
          }
        }}
      />
      {suffix ? <em>{suffix}</em> : null}
    </label>
  );
}

/** -100..100 slider with a number readout; double-click the label to reset. */
export function AdjustSlider({ label, value, onChange, help }) {
  return (
    <div className="bb-ie-slider">
      <button
        type="button"
        className="bb-ie-slider__label"
        onDoubleClick={() => onChange(0)}
        title="Double-click to reset"
      >
        {label}
      </button>
      <input
        type="range"
        min={-100}
        max={100}
        step={1}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        {...(help ? helpProps(help) : {})}
      />
      <output>{value}</output>
    </div>
  );
}
