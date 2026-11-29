/**
 * File → New Map lighting prompt (additive only; subtractive skips).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('New Map lighting prompt', () => {
  it('AppMenuBar asks Include Lighting only for additive; subtractive forces no lighting', () => {
    const menu = readSrc('editor/layout/AppMenuBar.jsx');
    expect(menu).toContain("title: 'Map Mode'");
    expect(menu).toContain("confirmLabel: 'Subtractive'");
    expect(menu).toContain("cancelLabel: 'Additive'");
    expect(menu).toContain("title: 'Lighting Rig'");
    expect(menu).toContain("confirmLabel: 'Include Lighting'");
    expect(menu).toContain('if (!subtractive)');
    expect(menu).toMatch(/seedLighting = false/);
    expect(menu).toMatch(/createNewMap\(\{[\s\S]*seedLighting/);
  });

  it('createNewMap forwards optional seedLighting into createNewMapLevelData', () => {
    const life = readSrc('editor/provider/useLevelLifecycle.js');
    expect(life).toContain('seedLighting');
    expect(life).toMatch(/seedLighting !== undefined \? \{ seedLighting \}/);
  });
});
