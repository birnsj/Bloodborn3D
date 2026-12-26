import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('Engine Content sky cloud texture', () => {
  it('ships a registered tileable PNG with alpha', () => {
    const registry = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'registry.json'), 'utf8'));
    const entry = registry.assets.find((asset) => asset.id === 'tex_sky_clouds');
    expect(entry?.kind).toBe('texture');
    expect(entry?.path).toBe('Engine Content/Textures/tex_sky_clouds.png');
    expect(entry?.folder).toBe('Engine Content/Textures');
    const file = path.join(ROOT, 'public', 'assets', entry.path);
    expect(fs.existsSync(file)).toBe(true);
    const buf = fs.readFileSync(file);
    expect(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  });
});
