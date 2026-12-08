/**
 * File menu exposes Create / Open Project and help ids.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const root = join(import.meta.dirname, '..');

function read(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

describe('create project menu', () => {
  it('AppMenuBar has Create Project and Open Project with help ids', () => {
    const menu = read('editor/layout/AppMenuBar.jsx');
    expect(menu).toContain('Create Project…');
    expect(menu).toContain('Open Project…');
    expect(menu).toContain('helpId="file.createProject"');
    expect(menu).toContain('helpId="file.openProject"');
    expect(menu).toContain('createEditorProject');
    expect(menu).toContain('createProjectSetup');
    expect(menu).toContain('openEditorProject');
    expect(menu).toContain('bootstrapProjectEditorSession');
    expect(menu).toContain('afterProjectSwitch');
    expect(menu).not.toMatch(/afterProjectSwitch[\s\S]{0,400}createNewMap\(/);
    expect(HELP_CONTENT['file.createProject']).toBeTruthy();
    expect(HELP_CONTENT['file.openProject']).toBeTruthy();
  });

  it('Create Project dialog includes Browse for parent folder', () => {
    const dialog = read('ui/dialogs/EditorDialogContext.jsx');
    const fields = read('ui/dialogs/CreateProjectSetupFields.jsx');
    expect(dialog).toContain('createProjectSetup');
    expect(dialog).toContain('pickProjectParentFolder');
    expect(fields).toContain('Browse…');
    expect(fields).toContain('Create in folder');
  });

  it('vite wires projectsApiPlugin', () => {
    expect(readFileSync(join(root, '..', 'vite.config.js'), 'utf8')).toMatch(/projectsApiPlugin\(\)/);
  });
});
