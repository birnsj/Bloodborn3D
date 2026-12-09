/**
 * Height marks for character mesh preview (meters).
 * Eye + Adult / Teenager / Child (from settings) + wall module.
 */

import {
  DEFAULT_CHARACTER_HEIGHT_METERS,
  getCharacterHeightMeters,
} from '../../core/characterHeightPresets.js';

export const PREVIEW_SCALE_EYE_METERS = 1.6;
export const PREVIEW_SCALE_WALL_METERS = 3.0;

/**
 * @param {{ adult?: number, teenager?: number, child?: number }|null|undefined} overrides
 */
export function buildPreviewScaleMarks(overrides = null) {
  const adult = getCharacterHeightMeters('adult', overrides);
  const teenager = getCharacterHeightMeters('teenager', overrides);
  const child = getCharacterHeightMeters('child', overrides);
  return Object.freeze([
    Object.freeze({ id: 'eye', meters: PREVIEW_SCALE_EYE_METERS, label: 'Eye 1.6 m', color: 0x7ec8ff }),
    Object.freeze({
      id: 'adult',
      meters: adult,
      label: `Adult ${adult.toFixed(2)} m`,
      color: 0xffd07a,
    }),
    Object.freeze({
      id: 'teenager',
      meters: teenager,
      label: `Teenager ${teenager.toFixed(2)} m`,
      color: 0xa8e6a0,
    }),
    Object.freeze({
      id: 'child',
      meters: child,
      label: `Child ${child.toFixed(2)} m`,
      color: 0xff9ec8,
    }),
    Object.freeze({
      id: 'wall',
      meters: PREVIEW_SCALE_WALL_METERS,
      label: 'Wall 3.0 m',
      color: 0xc9a0ff,
    }),
  ]);
}

/** Factory-default marks (Adult 1.75 / Teenager 1.65 / Child 1.30). */
export const PREVIEW_SCALE_MARKS = buildPreviewScaleMarks(DEFAULT_CHARACTER_HEIGHT_METERS);
