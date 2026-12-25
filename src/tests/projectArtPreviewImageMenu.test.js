/**
 * Project Art preview image right-click: open the image menu unless a region tool is on.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  openProjectArtPreviewImageMenu,
  projectArtRegionToolActive,
} from '../editor/projectArt/projectArtPreviewImageMenu.js';

function fakeEvent({ target } = {}) {
  return {
    target: target || { closest: () => null },
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    clientX: 12,
    clientY: 24,
  };
}

describe('projectArtPreviewImageMenu', () => {
  it('treats Select Region, Edit Region, and an in-progress drag as active region tools', () => {
    expect(projectArtRegionToolActive()).toBe(false);
    expect(projectArtRegionToolActive({ regionMode: true })).toBe(true);
    expect(projectArtRegionToolActive({ editMode: true })).toBe(true);
    expect(projectArtRegionToolActive({ drawing: true })).toBe(true);
  });

  it('opens the image menu when no region tool is active', () => {
    const event = fakeEvent();
    const openFromEvent = vi.fn();
    const items = [{ id: 'open-preview', label: 'Open Preview' }];
    expect(openProjectArtPreviewImageMenu(event, { openFromEvent, items })).toBe(true);
    expect(openFromEvent).toHaveBeenCalledWith(event, items);
  });

  it('keeps the menu closed while a region tool is active and still blocks the native menu', () => {
    const event = fakeEvent();
    const openFromEvent = vi.fn();
    expect(openProjectArtPreviewImageMenu(event, {
      regionToolActive: true,
      openFromEvent,
      items: [{ id: 'open-preview', label: 'Open Preview' }],
    })).toBe(false);
    expect(openFromEvent).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
  });

  it('leaves button right-clicks to the control itself', () => {
    const event = fakeEvent({
      target: { closest: (sel) => (String(sel).includes('button') ? {} : null) },
    });
    const openFromEvent = vi.fn();
    expect(openProjectArtPreviewImageMenu(event, {
      openFromEvent,
      items: [{ id: 'open-preview', label: 'Open Preview' }],
    })).toBe(false);
    expect(openFromEvent).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
