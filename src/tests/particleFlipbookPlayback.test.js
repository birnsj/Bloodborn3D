import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { particleCellAspect } from '../runtime/particles/createParticleEmitterVisual.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('particle flipbook playback', () => {
  it('draws particle textures upright and keeps non-square cells from stretching', () => {
    const src = readFileSync(path.join(SRC, 'runtime/particles/createParticleEmitterVisual.js'), 'utf8');
    expect(src).toContain('1.0 - gl_PointCoord.y');
    expect(src).toContain('uCellAspect');
    expect(particleCellAspect({ image: { width: 2048, height: 1024 } }, { columns: 16, rows: 4 })).toBeCloseTo(0.5);
    expect(particleCellAspect({ image: { width: 2048, height: 1024 } }, { columns: 16, rows: 5 })).toBeCloseTo(128 / 204.8);
    expect(particleCellAspect({ image: { width: 2048, height: 1024 } }, { columns: 15, rows: 4 })).toBeCloseTo((2048 / 15) / 256);
    expect(particleCellAspect({ image: { width: 512, height: 512 } }, { columns: 1, rows: 1 })).toBe(1);
    expect(particleCellAspect(null, { columns: 16, rows: 4 })).toBe(1);
  });
});
