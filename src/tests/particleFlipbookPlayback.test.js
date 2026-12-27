import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { particleCellAspect, textureHasOpaqueBlackMatte } from '../runtime/particles/createParticleEmitterVisual.js';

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

  it('scales particle size with camera distance when size attenuation is on', () => {
    const src = readFileSync(path.join(SRC, 'runtime/particles/createParticleEmitterVisual.js'), 'utf8');
    expect(src).toContain('uSizeAttenuation > 0.5');
    expect(src).toContain('uSizeScale / max(0.35, viewDist)');
    expect(src).toContain('em.sizeAttenuation !== false ? 1 : 0');
  });

  it('treats an opaque black-corner picture as a matte, and leaves alpha sheets alone', () => {
    const opaque = new Uint8ClampedArray(3 * 3 * 4);
    for (let i = 0; i < 9; i += 1) opaque[i * 4 + 3] = 255;
    opaque[4 * 4] = 180;
    opaque[4 * 4 + 1] = 40;
    const holed = new Uint8ClampedArray(opaque);
    holed[3] = 0;
    expect(textureHasOpaqueBlackMatte(opaque, 3, 3)).toBe(true);
    expect(textureHasOpaqueBlackMatte(holed, 3, 3)).toBe(false);
    const src = readFileSync(path.join(SRC, 'runtime/particles/createParticleEmitterVisual.js'), 'utf8');
    expect(src).toContain('textureHasOpaqueBlackMatte');
    expect(src).toContain('THREE.AdditiveBlending');
  });

  it('stands a bottom-weighted flipbook on the particle pivot', () => {
    const src = readFileSync(path.join(SRC, 'runtime/particles/createParticleEmitterVisual.js'), 'utf8');
    expect(src).toContain('uBottomAnchor > 0.5');
    expect(src).toContain('cellPx * (1.0 - 2.0 * gap)');
    expect(src).toContain('flipbookVisibleBottomGap');
    expect(src).toContain('uPointSizeMax');
  });

  it('gives fogged particle materials the fog uniforms Three refreshes', () => {
    const src = readFileSync(path.join(SRC, 'runtime/particles/createParticleEmitterVisual.js'), 'utf8');
    expect(src).toContain('THREE.UniformsLib.fog');
    expect(src).toContain('fog: true');
  });
});
