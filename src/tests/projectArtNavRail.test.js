// @vitest-environment jsdom
/**
 * Project Art left rail headings: embedded rails skip Library / Project Library,
 * and the full Project Art workspace keeps those titles.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import {
  buttonByText,
  cleanupMounted,
  click,
  mount,
} from './helpers/reactTestUtils.js';
import { ProjectArtNav } from '../editor/projectArt/panel/ProjectArtNav.jsx';
import {
  __testResetProjectArt,
  getProjectArtState,
} from '../editor/projectArt/projectArtStore.js';

function navProps(overrides = {}) {
  return {
    store: getProjectArtState(),
    tagCounts: [],
    folderDrop: { treeProps: {} },
    collections: [],
    selectedItems: [],
    openFromEvent: vi.fn(),
    runFolderAction: vi.fn(),
    prompt: vi.fn(async () => null),
    alert: vi.fn(),
    notify: vi.fn(),
    setStatus: vi.fn(),
    addExternalLibrary: vi.fn(),
    collectionDropTarget: null,
    createNewCollection: vi.fn(),
    runCollectionAction: vi.fn(),
    onCollectionDragOver: vi.fn(),
    onCollectionDragLeave: vi.fn(),
    onDropOnNewCollection: vi.fn(),
    onDropOnCollection: vi.fn(),
    ...overrides,
  };
}

function sectionTitles(container) {
  return [...container.querySelectorAll('.bb-project-art__nav-section-title, .bb-panel-chrome__title')]
    .map((el) => el.textContent.trim());
}

describe('Project Art nav rail headings', () => {
  beforeEach(() => {
    __testResetProjectArt();
  });

  afterEach(async () => {
    await cleanupMounted();
  });

  it('keeps Library and Project Library on the full workspace nav', async () => {
    const { container } = await mount(h(ProjectArtNav, navProps()));
    expect(sectionTitles(container)).toEqual(expect.arrayContaining([
      'Library',
      'Project Library',
      'Projects',
    ]));
    expect(buttonByText(container, 'New')).toBeTruthy();
    expect(container.querySelector('.bb-project-art__filter-list--compact')).toBeNull();
  });

  it('uses one Project Art head on an embedded rail and compact filters', async () => {
    const { container } = await mount(h(ProjectArtNav, navProps({
      embedded: true,
      showTags: false,
    })));
    const titles = sectionTitles(container);
    expect(titles).toContain('Project Art');
    expect(titles).toContain('Projects');
    expect(titles).not.toContain('Library');
    expect(titles).not.toContain('Project Library');
    expect(buttonByText(container, 'All Assets')).toBeTruthy();
    expect(buttonByText(container, 'Recent')).toBeTruthy();
    expect(buttonByText(container, 'Favorites')).toBeTruthy();
    expect(buttonByText(container, 'New')).toBeTruthy();
    expect(container.querySelector('.bb-project-art__filter-list--compact')).toBeTruthy();
  });

  it('hides the embedded head when the parent rail already shows Project Art', async () => {
    const { container } = await mount(h(ProjectArtNav, navProps({
      embedded: true,
      showEmbeddedHead: false,
      showTags: false,
    })));
    expect(container.querySelector('.bb-project-art__nav-embedded-head')).toBeNull();
    expect(sectionTitles(container)).not.toContain('Project Art');
    expect(container.querySelector('.bb-project-art__nav-embedded-head .bb-btn')).toBeNull();
    expect(buttonByText(container, 'All Assets')).toBeTruthy();
  });

  it('switches the gallery view from the compact filters', async () => {
    const { container } = await mount(h(ProjectArtNav, navProps({
      embedded: true,
      showTags: false,
    })));
    await click(buttonByText(container, 'All Assets'));
    expect(getProjectArtState().viewMode).toBe('all');
    await click(buttonByText(container, 'Recent'));
    expect(getProjectArtState().viewMode).toBe('recent');
    await click(buttonByText(container, 'Favorites'));
    expect(getProjectArtState().viewMode).toBe('favorites');
  });

  it('asks for a folder name from the embedded New button', async () => {
    const prompt = vi.fn(async () => null);
    const { container } = await mount(h(ProjectArtNav, navProps({
      embedded: true,
      showTags: false,
      prompt,
    })));
    await click(buttonByText(container, 'New'));
    expect(prompt).toHaveBeenCalledWith('New folder name', {
      title: 'New Folder',
      initialValue: 'New Folder',
    });
  });
});
