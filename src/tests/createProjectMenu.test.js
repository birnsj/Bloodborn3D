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
    expect(menu).toContain('restoreOrBootstrapProjectSession');
    expect(menu).toContain('afterProjectSwitch');
    expect(menu).not.toMatch(/afterProjectSwitch[\s\S]{0,400}createNewMap\(/);
    expect(read('editor/EditorContext.jsx')).toContain('restoreOrBootstrapProjectSession');
    expect(HELP_CONTENT['file.createProject']).toBeTruthy();
    expect(HELP_CONTENT['file.openProject']).toBeTruthy();
  });

  it('menubar shows tool name before active project and open level on the top bar', () => {
    const menu = read('editor/layout/AppMenuBar.jsx');
    const css = read('styles/editor.css');
    const identity = read('editor/productIdentity.js');
    expect(identity).toContain("TOOL_DISPLAY_NAME = 'Grid Works'");
    expect(identity).toContain("TOOL_LOGO_URL = '/branding/grid-works-logo.png'");
    expect(menu).toContain('src={TOOL_LOGO_URL}');
    expect(menu).toContain('TOOL_DISPLAY_NAME');
    expect(menu).toContain('bb-menubar__identity');
    expect(menu).toContain('bb-menubar__product');
    expect(menu).toContain('bb-menubar__scene');
    expect(menu).toContain('bb-menubar__project');
    expect(menu).toContain('bb-menubar__level');
    expect(menu).toContain('activeProjectName');
    expect(menu).toContain('levelLabel');
    expect(menu).toMatch(/document\.title/);
    expect(css).toMatch(/\.bb-menubar__identity\s*\{[^}]*margin-left:\s*auto/s);
    expect(css).toMatch(/\.bb-menubar__product\s*\{[^}]*height:\s*14px/s);
    expect(css).toMatch(/\.bb-menubar__scene\s*\{[^}]*display:\s*flex/s);
    expect(css).toMatch(/\.bb-menubar__project\s*\{[^}]*bb-text-bright/s);
  });

  it('Create Project dialog includes Browse for parent folder', () => {
    const dialog = read('ui/dialogs/EditorDialogContext.jsx');
    const fields = read('ui/dialogs/CreateProjectSetupFields.jsx');
    expect(dialog).toContain('createProjectSetup');
    expect(dialog).toContain('pickProjectParentFolder');
    expect(dialog).toContain('autoBrowseParent');
    expect(dialog).toContain('createProjectBrowseLockRef');
    expect(dialog).toContain('applyOpenedDialog');
    expect(dialog).toContain('if (opened) applyOpenedDialog(opened)');
    expect(dialog).not.toMatch(/if \(next\) applySetupDraft\(next\)/);
    expect(read('io/projectsClient.js')).toContain('pickFolderInFlight');
    expect(fields).toContain('Browse…');
    expect(fields).toContain('Create in folder');
    expect(fields).toContain('file browser');
    expect(fields).not.toContain('Windows Explorer');
    expect(dialog).toContain('FsBrowserProvider');
    expect(dialog).toContain('isFsBrowserPickOpen');
  });

  it('Open Project uses the in-app folder picker', () => {
    const menu = read('editor/layout/AppMenuBar.jsx');
    const client = read('io/projectsClient.js');
    expect(menu).toContain('pickOpenProjectFolder');
    expect(menu).toContain('projectDir: picked.path');
    expect(menu).not.toContain('listEditorProjects');
    expect(client).toContain('pickFsPath');
    expect(client).not.toContain('pick-folder');
  });

  it('vite wires projectsApiPlugin and the file browser API', () => {
    const vite = readFileSync(join(root, '..', 'vite.config.js'), 'utf8');
    expect(vite).toMatch(/projectsApiPlugin\(\)/);
    expect(vite).toMatch(/fsBrowserApiPlugin\(\)/);
    expect(readFileSync(join(root, '..', 'vite-plugins', 'projectsApi.js'), 'utf8')).toContain('REACT_PICKER');
  });
});
