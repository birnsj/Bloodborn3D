import { ScrubNumberInput } from './ScrubNumberInput.jsx';
import { isUnsetNumber, stepDecimals } from './optionalNumber.js';

/**
 * Scrub field (drag sideways, click to type) for a setting that may be left unset.
 *
 * `ScrubNumberInput` always shows a number, so while the setting is unset it shows `startAt` dimmed with
 * the `unsetLabel` beside it; nothing is stored until the value is changed. The × puts it back to unset.
 * `onChange` receives a number, or '' for unset, which is what the form values already use.
 */
export function OptionalScrubField({
  value,
  onChange,
  startAt,
  min,
  max,
  step = 1,
  disabled = false,
  unsetLabel = 'default',
  'aria-label': ariaLabel,
}) {
  const unset = isUnsetNumber(value);
  const decimals = stepDecimals(step);
  return (
    <span className={`bb-optional-scrub${unset ? ' bb-optional-scrub--unset' : ''}`}>
      <ScrubNumberInput
        value={unset ? startAt : Number(value)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(n) => onChange(Number(n.toFixed(decimals)))}
      />
      {unset ? (
        <em className="bb-optional-scrub__state">{unsetLabel}</em>
      ) : (
        <button
          type="button"
          className="bb-optional-scrub__clear"
          disabled={disabled}
          aria-label={`Clear ${ariaLabel || 'value'}`}
          onClick={() => onChange('')}
        >
          ×
        </button>
      )}
    </span>
  );
}
