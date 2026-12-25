// @vitest-environment jsdom
/**
 * Left-rail Project Art thumbnail Size slider: persist, clamp, and change the value.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { cleanupMounted, mount, setValue } from './helpers/reactTestUtils.js';
import {
  clampProjectArtRailThumbSize,
  displayProjectArtRailThumbSize,
  loadProjectArtRailThumbSize,
  PROJECT_ART_RAIL_THUMB_DEFAULT,
  PROJECT_ART_RAIL_THUMB_KEY,
  PROJECT_ART_RAIL_THUMB_MAX,
  PROJECT_ART_RAIL_THUMB_MIN,
  projectArtRailFillMax,
  saveProjectArtRailThumbSize,
} from '../editor/projectArt/projectArtRailThumbPrefs.js';
import {
  ProjectArtRailGalleryHead,
  ProjectArtRailThumbSize,
} from '../editor/projectArt/panel/ProjectArtRailThumbSize.jsx';

describe('Project Art rail thumbnail size prefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('clamps missing and out-of-range sizes', () => {
    expect(clampProjectArtRailThumbSize(undefined)).toBe(PROJECT_ART_RAIL_THUMB_DEFAULT);
    expect(clampProjectArtRailThumbSize(10)).toBe(PROJECT_ART_RAIL_THUMB_MIN);
    expect(clampProjectArtRailThumbSize(9000)).toBe(PROJECT_ART_RAIL_THUMB_MAX);
    expect(clampProjectArtRailThumbSize(72.4)).toBe(72);
  });

  it('uses the gallery width as the largest thumbnail so one image can fill the panel', () => {
    expect(projectArtRailFillMax(286.8)).toBe(286);
    expect(projectArtRailFillMax(0)).toBe(128);
    expect(displayProjectArtRailThumbSize(400, 286)).toBe(286);
    expect(displayProjectArtRailThumbSize(96, 286)).toBe(96);
  });

  it('loads the default then persists a resized thumbnail size', () => {
    expect(loadProjectArtRailThumbSize()).toBe(PROJECT_ART_RAIL_THUMB_DEFAULT);
    expect(saveProjectArtRailThumbSize(80)).toBe(80);
    expect(localStorage.getItem(PROJECT_ART_RAIL_THUMB_KEY)).toBe('80');
    expect(loadProjectArtRailThumbSize()).toBe(80);
    expect(saveProjectArtRailThumbSize(280)).toBe(280);
    expect(loadProjectArtRailThumbSize()).toBe(280);
  });
});

describe('Project Art rail thumbnail Size slider', () => {
  afterEach(async () => {
    await cleanupMounted();
  });

  it('moves the thumbnail size from the slider', async () => {
    let size = 48;
    const view = await mount(h(ProjectArtRailThumbSize, {
      value: size,
      onChange: (next) => { size = next; },
    }));
    const slider = view.container.querySelector('input[type="range"]');
    expect(slider).toBeTruthy();
    expect(slider.getAttribute('aria-label')).toBe('Thumbnail size');
    await setValue(slider, 96);
    expect(size).toBe(96);
  });

  it('lets the slider reach the gallery fill width', async () => {
    const view = await mount(h(ProjectArtRailThumbSize, {
      value: 48,
      max: 286,
      onChange: () => {},
    }));
    const slider = view.container.querySelector('input[type="range"]');
    expect(slider.getAttribute('max')).toBe('286');
  });

  it('puts Gallery and Size together above the thumbnail grid', async () => {
    const view = await mount(h(ProjectArtRailGalleryHead, {
      value: 48,
      max: 286,
      onChange: () => {},
    }));
    expect(view.container.textContent).toContain('Gallery');
    const slider = view.container.querySelector('input[type="range"]');
    expect(slider).toBeTruthy();
    expect(slider.getAttribute('max')).toBe('286');
  });
});
