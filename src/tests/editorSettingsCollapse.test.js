import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    expect(dialog).not.toContain('bb-settings__heading');
  });
});
