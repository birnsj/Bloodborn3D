/**
 * Height marks for character mesh preview (meters).
 * Matches Encyclopedia Metrics: eye 1.6, Meshy ~1.7, import ~1.75, wall module 3.0.
 */

export const PREVIEW_SCALE_MARKS = Object.freeze([
  { id: 'eye', meters: 1.6, label: 'Eye 1.6 m', color: 0x7ec8ff },
  { id: 'meshy', meters: 1.7, label: 'Meshy ~1.7 m', color: 0xa8e6a0 },
  { id: 'import', meters: 1.75, label: 'Import ~1.75 m', color: 0xffd07a },
  { id: 'wall', meters: 3.0, label: 'Wall 3.0 m', color: 0xc9a0ff },
]);
