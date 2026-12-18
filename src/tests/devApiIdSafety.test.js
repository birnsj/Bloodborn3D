import { describe, expect, it } from 'vitest';
import { isSafeEntityId, requireSafeEntityId } from '../../vite-plugins/fsSafety.js';

describe('dev API entity ids', () => {
  it('accepts the ids the editor generates', () => {
    for (const id of ['char_a1b2c3d4e5f6', 'anim_0123456789ab', 'mat_x', 'rdp_1', 'sky.v2-final']) {
      expect(isSafeEntityId(id), id).toBe(true);
    }
  });

  it('rejects ids that could leave the folder or are not file names', () => {
    for (const id of ['', '..', '../x', 'a/b', 'a\\b', '.hidden', 'a..b', 'C:evil', 'a b', 'x'.repeat(121), null, 5]) {
      expect(isSafeEntityId(id), String(id)).toBe(false);
    }
  });

  it('requireSafeEntityId throws INVALID_ID and passes valid ids through', () => {
    expect(requireSafeEntityId('char_ok')).toBe('char_ok');
    try {
      requireSafeEntityId('../../etc/passwd');
      throw new Error('should have thrown');
    } catch (err) {
      expect(err.code).toBe('INVALID_ID');
    }
  });

  // Characters / animations create+delete id validation is exercised end-to-end in
  // devApiRouteSafety.test.js. The five asset-resource creates below share one helper, so
  // they keep this static guard (each create must validate body.id).
  it('every asset-resource create handler validates body.id', async () => {
    const { readFileSync } = await import('node:fs');
    // Material / prefab / lensflare / skybox / particle create live in assetResourceOps.js.
    const assets = readFileSync(new URL('../../vite-plugins/assetResourceOps.js', import.meta.url), 'utf8');
    expect((assets.match(/requireSafeEntityId\(body\.id\)/g) || []).length).toBe(5);
  });
});
