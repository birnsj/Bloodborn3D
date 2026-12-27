/**
 * The editor shell is drawn with `transform: scale(uiScale)`: pointer coordinates are screen
 * pixels while CSS left / top / width / height inside `.bb-app` are layout pixels.
 */

/** UI scale that applies to an element under `.bb-app` (1 when unscaled or outside it). */
export function readUiScale(el) {
  const app = el?.closest?.('.bb-app');
  if (!app || typeof getComputedStyle !== 'function') return 1;
  const raw = getComputedStyle(app).getPropertyValue('--bb-ui-scale');
  const scale = Number.parseFloat(String(raw || '').trim());
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** Number of a `"12px"` style value, or null for anything else. */
export function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}
