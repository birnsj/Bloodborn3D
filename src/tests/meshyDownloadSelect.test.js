import { describe, expect, it } from 'vitest';
import { selectPreferredGlbName } from '../dev/meshy/meshySession.js';

describe('Meshy downloaded GLB selection', () => {
  it('prefers model.glb over incidental copies', () => {
    expect(selectPreferredGlbName([
      'textures/extra.glb',
      'model.glb',
      'thumb.glb',
    ])).toBe('model.glb');
  });

  it('avoids pre-remesh when remesh was requested', () => {
    expect(selectPreferredGlbName([
      'pre_remesh_model.glb',
      'model.glb',
    ], { preferRemeshed: true })).toBe('model.glb');

    expect(selectPreferredGlbName([
      'output/pre-remesh.glb',
      'output/remeshed.glb',
    ], { preferRemeshed: true })).toBe('output/remeshed.glb');
  });

  it('still returns a GLB when only pre-remesh exists', () => {
    expect(selectPreferredGlbName([
      'pre_remesh_model.glb',
    ], { preferRemeshed: true })).toBe('pre_remesh_model.glb');
  });
});
