import * as THREE from 'three';

/** Preview length of each pivot axis, in metres. */
export const PARTICLE_PREVIEW_PIVOT_AXIS = 0.45;

/** Gold mark radius in the preview, in drawing-buffer pixels. */
export const PARTICLE_PREVIEW_PIVOT_MARK_PX = 8;

const MARK_RADIUS = 0.035;

function overlayMaterial(material) {
  // Draw with the scene, behind the flame. A mark on top of the sprite covers the
  // base, and that cover grows as the camera gets closer, so the flame looks raised.
  material.depthTest = false;
  material.depthWrite = false;
  material.transparent = true;
  return material;
}

/**
 * Effect origin for the Visual FX preview. Hidden until the Pivot checkbox is on.
 * RGB axes mark the placement point; the gold bead is that point.
 * Preview only — not saved with the effect.
 */
export function createParticlePreviewPivot() {
  const root = new THREE.Group();
  root.name = 'bb-particle-preview-pivot';
  root.visible = false;

  const axes = new THREE.AxesHelper(PARTICLE_PREVIEW_PIVOT_AXIS);
  axes.renderOrder = -1;
  axes.traverse((obj) => {
    if (obj.material) overlayMaterial(obj.material);
    obj.renderOrder = -1;
  });
  root.add(axes);

  const mark = new THREE.Mesh(
    new THREE.SphereGeometry(MARK_RADIUS, 12, 10),
    overlayMaterial(new THREE.MeshBasicMaterial({ color: 0xf2c14e })),
  );
  mark.name = 'bb-particle-preview-pivot-mark';
  mark.renderOrder = -1;
  root.add(mark);

  return {
    root,
    setVisible(on) {
      root.visible = on === true;
    },
    /** Keep the gold mark a small point as the preview camera moves closer. */
    setView(camera, viewportHeight) {
      if (!camera || !(viewportHeight > 0)) return;
      const depth = Math.max(0.05, camera.position.distanceTo(root.position));
      const projY = Math.max(0.0001, camera.projectionMatrix.elements[5]);
      const world = (PARTICLE_PREVIEW_PIVOT_MARK_PX * depth) / (projY * viewportHeight * 0.5);
      mark.scale.setScalar(Math.max(0.02, world / MARK_RADIUS));
    },
    dispose() {
      axes.geometry.dispose();
      const axisMat = axes.material;
      if (Array.isArray(axisMat)) axisMat.forEach((m) => m.dispose());
      else axisMat?.dispose?.();
      mark.geometry.dispose();
      mark.material.dispose();
    },
  };
}
