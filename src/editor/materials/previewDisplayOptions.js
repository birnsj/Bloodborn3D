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
  { id: 'studio', label: 'Studio' },
  { id: 'day', label: 'Day' },
  { id: 'overcast', label: 'Overcast' },
  { id: 'dawn', label: 'Dawn' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
  { id: 'neutral', label: 'Neutral' },
];

/** 'studio' keeps the original preview look (no Sky Box applied). */
export const DEFAULT_PREVIEW_SKY = 'studio';
