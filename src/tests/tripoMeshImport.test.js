/**
 * Tripo import preparation shared by the Tripo CLI and Tripo Studio APIs.
 */
import { describe, expect, it } from 'vitest';
import { prepareTripoMeshImport } from '../../vite-plugins/tripoMeshImport.js';
import { buildTestTriangleGlb } from '../dev/mesh/glbPivot.js';
import { isSkeletalMeshAsset } from '../editor/characters/skeletalMeshAssets.js';

/** The test triangle with a `skins` entry added to its JSON chunk. */
function skinnedGlb() {
  const glb = buildTestTriangleGlb([-0.1, -0.25, -0.05, 0.1, -0.25, -0.05, 0, 0.25, 0.05]);
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8').trim());
  json.skins = [{ joints: [0] }];
  let text = JSON.stringify(json);
  text += ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4);
  const chunk = Buffer.from(text, 'utf8');
  const header = Buffer.from(glb.subarray(0, 20));
  header.writeUInt32LE(chunk.length, 12);
  const out = Buffer.concat([header, chunk, glb.subarray(20 + jsonLength)]);
  out.writeUInt32LE(out.length, 8);
  return out;
}

const asEntry = (prepared) => ({ kind: 'mesh', tags: prepared.tags, meta: prepared.meta });

describe('prepareTripoMeshImport', () => {
  it('marks a rigged model so Characters can pick it, for either provider', () => {
    for (const tags of [['tripo', 'ai-generated'], ['tripo-studio', 'mcp', 'ai-generated']]) {
      const prepared = prepareTripoMeshImport(skinnedGlb(), {
        fileName: 'hero.glb', body: { character: true }, tags,
      });
      expect(prepared.tags).toEqual([...tags, 'rigged']);
      expect(prepared.meta.hasSkinned).toBe(true);
      expect(isSkeletalMeshAsset(asEntry(prepared))).toBe(true);
    }
  });

  it('leaves an unrigged model unmarked but still sets its pivot and height', () => {
    const glb = buildTestTriangleGlb([-0.1, -0.25, -0.05, 0.1, -0.25, -0.05, 0, 0.25, 0.05]);
    const prepared = prepareTripoMeshImport(glb, {
      fileName: 'crate.glb', body: { character: true, heightMeters: 1.5 }, tags: ['tripo'],
    });
    expect(prepared.tags).toEqual(['tripo']);
    expect(prepared.meta.targetHeightMeters).toBe(1.5);
    expect(isSkeletalMeshAsset(asEntry(prepared))).toBe(false);
  });

  it('passes a non-GLB file through unchanged', () => {
    const raw = Buffer.from('fbx');
    expect(prepareTripoMeshImport(raw, { fileName: 'model.fbx', tags: ['tripo'] }))
      .toEqual({ buffer: raw, tags: ['tripo'], meta: {} });
  });
});
