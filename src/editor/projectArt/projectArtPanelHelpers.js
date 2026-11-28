export const PROJECT_ART_LEFT_MIN = 180;
export const PROJECT_ART_LEFT_MAX = 300;
export const PROJECT_ART_RIGHT_MIN = 300;
export const PROJECT_ART_RIGHT_MAX = 460;
export const PROJECT_ART_DETAIL_TABS = ['details', 'prompt', 'generation'];

export function formatArtDate(iso) {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString();
  } catch {
    return String(iso);
  }
}

export function summarizeFormValues(formValues) {
  if (!formValues || typeof formValues !== 'object') return null;
  const keys = ['aspectRatio', 'resolution', 'width', 'height', 'steps', 'guidance', 'seed'];
  const parts = [];
  for (const key of keys) {
    if (formValues[key] != null && formValues[key] !== '') {
      parts.push(`${key}: ${formValues[key]}`);
    }
  }
  if (!parts.length) {
    const entries = Object.entries(formValues).filter(([, v]) => v != null && v !== '');
    if (!entries.length) return null;
    return entries.map(([k, v]) => `${k}: ${v}`).join(' · ');
  }
  return parts.join(' · ');
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
