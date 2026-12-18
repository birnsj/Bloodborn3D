import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(process.cwd(), 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

describe('Sky checkbox vs Sky Box', () => {
  it('the shared sky sync always keeps the ground and applies a Sky Box id, never a procedural sky', () => {
    const sync = read('editor/preview/previewSkySync.js');
    expect(sync).toContain('skyRig.setGroundAlways(true)');
    expect(sync).toContain('applyPreviewSky(renderer, scene, sky)');
    expect(sync).not.toContain('proceduralSky');
  });

  it('Meshy/Animation preview always shows the ground and does not swap in a procedural sky', () => {
    const preview = read('editor/meshy/MeshyModelPreview.jsx');
    expect(preview).toContain('createPreviewSkySync');
    expect(preview).toContain('renderer.shadowMap.enabled = true');
    expect(preview).toContain('skyRig.setGroundReceivesShadow(true)');
    expect(preview).not.toContain('proceduralSky');
  });

  it('Characters pawn preview always shows the ground and shadows, and applies the sky id only', () => {
    const preview = read('editor/characters/DefaultPawnCylinderPreview.jsx');
    expect(preview).toContain('skyRig.setGroundAlways(true)');
    expect(preview).toContain('renderer.shadowMap.enabled = true');
    expect(preview).toContain('setGroundReceivesShadow(true)');
    expect(preview).toContain('syncShadows()');
    expect(preview).not.toMatch(/castShadows\s*=/);
    expect(preview).not.toContain('proceduralSky');
    expect(preview).toContain('createPreviewSkySync');
    // The sky is synced before the camera rig steps, so lighting follows the frame's sky.
    expect(preview).toMatch(/syncSky\(\);\s*[\s\S]*?rig\.update\(dt\)/);
  });
});
