/**
 * Hide scene fog for one viewport pane without changing the `scene.fog` object.
 *
 * Three.js compares `material.fog` identity per draw; swapping `scene.fog` between
 * an object and null makes every material re-resolve its shader program (measured
 * about 5 ms per frame in the four-pane Integrated level). Keeping the same fog
 * object and zeroing its strength renders identically to "no fog" and keeps the
 * program stable. The values are restored right after the pane draws.
 */

/** Distances far beyond any camera far plane, so linear fog never reaches a fragment. */
const FOG_OFF_NEAR = 1e9;
const FOG_OFF_FAR = 2e9;

/**
 * @param {import('three').Fog | import('three').FogExp2 | null | undefined} fog
 * @returns {(() => void) | null} restore function, or null when there was nothing to hide
 */
export function suppressFog(fog) {
  if (!fog) return null;
  if (fog.isFogExp2) {
    const density = fog.density;
    fog.density = 0;
    return () => { fog.density = density; };
  }
  if (fog.isFog) {
    const { near, far } = fog;
    fog.near = FOG_OFF_NEAR;
    fog.far = FOG_OFF_FAR;
    return () => { fog.near = near; fog.far = far; };
  }
  return null;
}
