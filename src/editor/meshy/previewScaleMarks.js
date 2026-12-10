/**
 * Height marks for character mesh preview (meters).
 * Adult / Teenager / Child are **eye** lines (Edit → Settings → Character heights)
 * plus wall module. Import normalize scales stature so eyes hit the Age line.
 */

import {
  DEFAULT_CHARACTER_HEIGHT_METERS,
  getCharacterEyeHeightMeters,
} from '../../core/characterHeightPresets.js';

export const PREVIEW_SCALE_WALL_METERS = 3.0;

/** @deprecated Use Adult eye mark (default 1.60 m). Kept for older imports. */
export const PREVIEW_SCALE_EYE_METERS = DEFAULT_CHARACTER_HEIGHT_METERS.adult;

/**
 * @param {{ adult?: number, teenager?: number, child?: number }|null|undefined} overrides
 */
export function buildPreviewScaleMarks(overrides = null) {
  const adult = getCharacterEyeHeightMeters('adult', overrides);
  const teenager = getCharacterEyeHeightMeters('teenager', overrides);
  const child = getCharacterEyeHeightMeters('child', overrides);
  return Object.freeze([
    Object.freeze({
      id: 'adult',
      meters: adult,
      label: `Adult eyes ${adult.toFixed(2)} m`,
      color: 0xffd07a,
    }),
    Object.freeze({
      id: 'teenager',
      meters: teenager,
      label: `Teenager eyes ${teenager.toFixed(2)} m`,
      color: 0xa8e6a0,
    }),
    Object.freeze({
      id: 'child',
      meters: child,
      label: `Child eyes ${child.toFixed(2)} m`,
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

/** Factory-default marks (Adult / Teenager / Child eye lines + wall). */
export const PREVIEW_SCALE_MARKS = buildPreviewScaleMarks(DEFAULT_CHARACTER_HEIGHT_METERS);
