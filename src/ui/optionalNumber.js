/**
 * Blank ('' / null / not a number) means "not set": the setting is left out and the provider uses its own default.
 * A real 0 is a value, not blank.
 */
export function isUnsetNumber(value) {
  return value === '' || value == null || !Number.isFinite(Number(value));
}

/** Digits after the point in `step`, so 0.05 steps never leave float noise like 0.30000000000000004. */
export function stepDecimals(step) {
  const text = String(step);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}
