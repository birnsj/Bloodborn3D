/**
 * Editor helper sizes are set in screen pixels, not world units, so they stay readable at any
 * distance. The render loop stores each pane's height in CSS px on `camera.userData.screenHeightPx`;
 * without it (tests, first frame) the 800 px reference is used.
 */
import * as THREE from 'three';

const REF_HEIGHT_PX = 800;

/** World length (meters) that `px` screen pixels cover at `center`, for this camera. */
export function screenPxToWorld(camera, center, px) {
  const heightPx = camera?.userData?.screenHeightPx || REF_HEIGHT_PX;
  if (camera?.isOrthographicCamera) {
    const frustumH = Math.abs(camera.top - camera.bottom) || 1;
    return (px * frustumH) / heightPx;
  }
  const dist = Math.max(0.01, camera.position.distanceTo(center));
  const visibleHeight = 2 * dist * Math.tan(THREE.MathUtils.degToRad((camera.fov || 50) / 2));
  return (px * visibleHeight) / heightPx;
}
