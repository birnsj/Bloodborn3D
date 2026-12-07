import { openArtModeLabel } from '../../../providers/openart/openArtModes.js';

function humanizeMode(mode) {
  return String(mode || '')
    .replace(/2/g, ' to ')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Prefer short closed-select labels; full description stays on option title. */
export function shortModeLabel(modeEntry) {
  const mode = String(modeEntry?.mode || modeEntry || '');
  if (modeEntry?.label) return modeEntry.label;
  const labeled = openArtModeLabel(mode);
  if (labeled !== mode) return labeled;
  const desc = String(modeEntry?.description || '').split(/[.—]/)[0].trim();
  if (desc && desc.length > 0 && desc.length <= 36) return desc;
  return humanizeMode(mode);
}
