/**
 * Material preview choices (shape icons and Sky Box presets).
 * Ids are plain data; runtime/previewSky.js turns a sky id into lighting.
 */

export const PREVIEW_SHAPES = [
  { id: 'sphere', label: 'Sphere' },
  { id: 'cube', label: 'Cube' },
  { id: 'plane', label: 'Plane' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'cone', label: 'Cone' },
  { id: 'torus', label: 'Torus' },
];

export const PREVIEW_SKIES = [
  { id: 'none', label: 'None' },
  { id: 'day', label: 'Day' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
  { id: 'neutral', label: 'Neutral' },
];

/**
 * Sentinel: no Sky Box — original dark preview look.
 * Id is `none` (not `studio`) so the picker cannot be confused with **Studio HDR**
 * (`sky_studio_hdr`). Older saved choices still use `studio`; treat those as None.
 */
export const DEFAULT_PREVIEW_SKY = 'none';

/** Seeded Poly Haven studio HDR skybox id — preferred default when the library has it. */
export const STUDIO_HDR_PREVIEW_SKY = 'sky_studio_hdr';

/** True when the preview should keep the original look (no Sky Box handle). */
export function isPreviewSkyNone(skyId) {
  return !skyId || skyId === DEFAULT_PREVIEW_SKY || skyId === 'studio';
}

/**
 * Resolve the Sky Box <select> value so None never remaps onto a library sky
 * (e.g. Stormy Dusk). Old flat-preset ids (`day`) still map to seeded `sky_day`.
 */
export function resolveSkyBoxSelectValue(sky, skies = []) {
  if (isPreviewSkyNone(sky)) return DEFAULT_PREVIEW_SKY;
  const id = typeof sky === 'string' ? sky.trim() : '';
  if (!id) return DEFAULT_PREVIEW_SKY;
  if (skies.some((s) => s.id === id)) return id;
  const prefixed = id.startsWith('sky_') ? id : `sky_${id}`;
  if (prefixed !== id && skies.some((s) => s.id === prefixed)) return prefixed;
  return id;
}
