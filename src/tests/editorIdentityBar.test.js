// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { EDITOR_IDENTITY } from '../editor/layout/editorIdentity.js';
import { EditorIdentityBar } from '../editor/layout/EditorIdentityBar.jsx';
import { PlaceholderWorkspace } from '../editor/layout/PlaceholderWorkspace.jsx';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';

describe('editor identity bar', () => {
  afterEach(async () => { await cleanupMounted(); });

  it('covers every live and placeholder editor with a title and icon', () => {
    expect(Object.keys(EDITOR_IDENTITY).sort()).toEqual([
      'ai',
      'animationEditor',
      'canvas',
      'charactersEditor',
      'dialogue',
      'imageEditor',
      'lensflareEditor',
      'level',
      'lineProducer',
      'materialEditor',
      'modularPieces',
      'particleEditor',
      'prefabEditor',
      'projectArt',
      'scripting',
      'skyboxEditor',
      'textureEditor',
      'ui',
      'videoEditor',
    ]);
    for (const [id, identity] of Object.entries(EDITOR_IDENTITY)) {
      expect(identity.title, id).toBeTruthy();
      expect(typeof identity.Icon, id).toBe('function');
      expect(identity.color, id).toMatch(/^#/);
    }
  });

  it('draws the editor icon and title', async () => {
    const { container } = await mount(createElement(EditorIdentityBar, { editorId: 'materialEditor' }));
    const bar = container.querySelector('[data-bb-editor-identity="materialEditor"]');
    expect(bar).toBeTruthy();
    expect(bar.querySelector('.bb-editor-identity__title').textContent).toBe('Materials');
    expect(bar.querySelector('.bb-editor-identity__icon svg')).toBeTruthy();
    expect(bar.querySelector('.bb-editor-identity__icon').style.color).toBe('rgb(212, 165, 116)');
  });

  it('keeps the asset-editor titles even when the dock tab shows a file name', async () => {
    const cases = [
      ['textureEditor', 'Textures'],
      ['imageEditor', 'Image Works'],
      ['particleEditor', 'Visual FX'],
      ['skyboxEditor', 'Sky Works'],
      ['lensflareEditor', 'Light Works'],
      ['level', 'Level Editor'],
      ['canvas', 'Whiteboard'],
    ];
    for (const [editorId, title] of cases) {
      const { container } = await mount(createElement(EditorIdentityBar, { editorId }));
      expect(container.querySelector('.bb-editor-identity__title').textContent).toBe(title);
    }
  });

  it('shows the placeholder workspace identity above the reserved card', async () => {
    const { container } = await mount(createElement(PlaceholderWorkspace, { workspaceId: 'scripting' }));
    const bar = container.querySelector('[data-bb-editor-identity="scripting"]');
    expect(bar.querySelector('.bb-editor-identity__title').textContent).toBe('Visual Scripting');
    expect(container.querySelector('.bb-placeholder-workspace__card h2').textContent).toBe('Visual Scripting');
  });

  it('renders nothing for an unknown editor id', async () => {
    const { container } = await mount(createElement(EditorIdentityBar, { editorId: 'outliner' }));
    expect(container.querySelector('.bb-editor-identity')).toBeNull();
  });
});
