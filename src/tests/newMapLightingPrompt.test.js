/**
 * File → New Map setup window (Additive/Subtractive + Sky yes/no).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_NEW_MAP_SETUP } from '../ui/dialogs/newMapSetupDefaults.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

describe('New Map setup window', () => {
  it('defaults to additive with sky on', () => {
    expect(DEFAULT_NEW_MAP_SETUP.mapMode).toBe('additive');
    expect(DEFAULT_NEW_MAP_SETUP.seedSky).toBe(true);
  });

  it('AppMenuBar opens one newMapSetup window and forwards seedSky', () => {
    const menu = readSrc('editor/layout/AppMenuBar.jsx');
    expect(menu).toContain('newMapSetup');
    expect(menu).toContain('seedLighting: setup.seedSky');
    expect(menu).toContain('mapMode: setup.mapMode');
    expect(menu).not.toContain("title: 'Map Mode'");
    expect(menu).not.toContain("title: 'Lighting Rig'");
  });

  it('dialog context exposes newMapSetup with Additive/Subtractive and Sky fields', () => {
    const dialogs = readSrc('ui/dialogs/EditorDialogContext.jsx');
    expect(dialogs).toContain('newMapSetup');
    expect(dialogs).toContain("kind: 'newMap'");
    expect(dialogs).toContain('NewMapSetupFields');
    const fields = readSrc('ui/dialogs/NewMapSetupFields.jsx');
    expect(fields).toContain('Additive');
    expect(fields).toContain('Subtractive');
    expect(fields).toContain('Sky setup');
  });

  it('createNewMap forwards optional seedLighting into createNewMapLevelData', () => {
    const life = readSrc('editor/provider/useLevelLifecycle.js');
    expect(life).toContain('seedLighting');
    expect(life).toMatch(/seedLighting !== undefined \? \{ seedLighting \}/);
  });
});
