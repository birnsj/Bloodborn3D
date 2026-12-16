import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('characters ragdoll preview camera', () => {
  it('keeps Enable ragdoll on the pawn canvas (no Meshy remount)', () => {
    const workspace = fs.readFileSync(
      path.join(SRC, 'editor/characters/CharactersWorkspace.jsx'),
      'utf8',
    );
    expect(workspace).not.toMatch(/ragdollActive\s*\|\|\s*playingClip/);
    expect(workspace).toMatch(/meshPreviewUrl\s*&&\s*playingClip/);
    expect(workspace).toMatch(/ragdollActive=\{ragdollActive\}/);

    const pawn = fs.readFileSync(
      path.join(SRC, 'editor/characters/DefaultPawnCylinderPreview.jsx'),
      'utf8',
    );
    expect(pawn).toContain('createPreviewRagdoll');
    expect(pawn).toContain('ragdoll.step');
    expect(pawn).toMatch(/Ragdoll runs in-place/);
    // Lift mesh off the pawn hierarchy so bone sync does not shred the skin, and
    // hide the upright collision capsule that was mistaken for Show collision.
    expect(pawn).toContain('parkMeshForRagdoll');
    expect(pawn).toContain('setPawnChromeVisible');
    // Show collision draws standing wireframes before Apply, limp helpers while falling.
    expect(pawn).toContain('buildStandingRagdollCollisionHelpers');
    expect(pawn).toContain('syncStandingCollisionHelpers');
  });
});
