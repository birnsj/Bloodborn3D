import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PARTICLE_PREVIEW_PIVOT_AXIS,
  PARTICLE_PREVIEW_PIVOT_MARK_PX,
  createParticlePreviewPivot,
} from '../editor/particles/particlePreviewPivot.js';

describe('particle preview pivot', () => {
  it('starts hidden at the effect origin and toggles without saving', () => {
    const pivot = createParticlePreviewPivot();
    expect(pivot.root.name).toBe('bb-particle-preview-pivot');
    expect(pivot.root.visible).toBe(false);
    expect(pivot.root.position.toArray()).toEqual([0, 0, 0]);
    const mark = pivot.root.getObjectByName('bb-particle-preview-pivot-mark');
    expect(mark).toBeTruthy();
    expect(mark.position.toArray()).toEqual([0, 0, 0]);
    expect(mark.material.depthTest).toBe(false);
    expect(mark.renderOrder).toBeLessThan(0);
    pivot.setVisible(true);
    expect(pivot.root.visible).toBe(true);
    pivot.setVisible(false);
    expect(pivot.root.visible).toBe(false);
    expect(PARTICLE_PREVIEW_PIVOT_AXIS).toBeGreaterThan(0);
    pivot.dispose();
  });

  it('keeps the gold mark the same screen size as the camera moves closer', () => {
    const pivot = createParticlePreviewPivot();
    const mark = pivot.root.getObjectByName('bb-particle-preview-pivot-mark');
    const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    camera.position.set(0, 0, 4);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    pivot.setView(camera, 800);
    const far = mark.scale.x;
    camera.position.set(0, 0, 1);
    camera.updateMatrixWorld();
    pivot.setView(camera, 800);
    const close = mark.scale.x;
    expect(close).toBeLessThan(far);
    expect(close / far).toBeCloseTo(0.25, 5);
    expect(PARTICLE_PREVIEW_PIVOT_MARK_PX).toBeGreaterThan(0);
    pivot.dispose();
  });
});
