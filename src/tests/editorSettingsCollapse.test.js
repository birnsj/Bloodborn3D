import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { categoryRowQuery, settingsTextMatch } from '../editor/editorSettingsSearch.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dialog = fs.readFileSync(
  path.join(SRC, 'editor/EditorSettingsDialog.jsx'),
  'utf8',
);

describe('Editor Settings collapsible categories', () => {
  it('uses CollapsibleGroup with Expand/Collapse All and settings. storage keys', () => {
    expect(dialog).toContain('CollapsibleGroup');
    expect(dialog).toContain('CollapsibleGroupToolbar');
    expect(dialog).toContain("storagePrefixes={['settings.']}");
    expect(dialog).toContain('storageKey="settings.appearance"');
    expect(dialog).toContain('storageKey="settings.camera"');
    expect(dialog).toContain('storageKey="settings.openai"');
    expect(dialog).toContain('storageKey="settings.general"');
    expect(dialog).toContain('GameViewSettingsSection');
    expect(dialog).not.toContain('bb-settings__heading');
  });

  it('has a search field that filters settings rows', () => {
    expect(dialog).toContain('bb-settings__search');
    expect(dialog).toContain('settingsTextMatch');
    expect(dialog).toContain('searchQuery');
    expect(dialog).toContain("helpProps('settings.search')");
    expect(dialog).toContain('forceOpen={filtering ? true : null}');
  });
});

describe('settingsTextMatch', () => {
  it('matches labels and hints case-insensitively', () => {
    expect(settingsTextMatch('', 'Orbit speed')).toBe(true);
    expect(settingsTextMatch('orbit', 'Orbit speed', 'How fast RMB')).toBe(true);
    expect(settingsTextMatch('INVERT', 'Invert Y', 'Flips vertical')).toBe(true);
    expect(settingsTextMatch('meshy', 'UI scale', 'chrome only')).toBe(false);
  });

  it('categoryRowQuery clears the filter when the section title matches', () => {
    expect(categoryRowQuery('camera', 'Camera', 'orbit')).toBe('');
    expect(categoryRowQuery('orbit', 'Appearance')).toBe('orbit');
  });
});
