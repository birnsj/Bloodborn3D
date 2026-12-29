/**
 * Workspace strip fit: labels while they fit, then icons, then overflow.
 * Level Editor and the active workspace stay pinned.
 */
import { describe, expect, it } from 'vitest';
import {
  pickWorkspaceNavOverflow,
  sameWorkspaceNavFit,
} from '../editor/layout/workspaceNavFit.js';

const item = (id, width, pinned = false) => ({ id, width, pinned });

describe('workspace nav fit', () => {
  it('keeps every item when the row fits', () => {
    const items = [item('level', 90, true), item('materials', 40), item('ui', 40)];
    expect(pickWorkspaceNavOverflow(200, 28, 2, items)).toEqual([]);
  });

  it('moves trailing unpinned items into overflow and keeps pinned tabs', () => {
    const items = [
      item('level', 90, true),
      item('materials', 30),
      item('textures', 30),
      item('ui', 30),
      item('projectArt', 90, true),
    ];
    const overflow = pickWorkspaceNavOverflow(180, 28, 2, items);
    expect(overflow).toContain('ui');
    expect(overflow).not.toContain('level');
    expect(overflow).not.toContain('projectArt');
    expect(overflow[overflow.length - 1]).toBe('ui');
  });

  it('treats an unchanged fit as the same result', () => {
    expect(sameWorkspaceNavFit(
      { icons: true, overflowIds: ['ui'] },
      { icons: true, overflowIds: ['ui'] },
    )).toBe(true);
    expect(sameWorkspaceNavFit(
      { icons: true, overflowIds: ['ui'] },
      { icons: false, overflowIds: ['ui'] },
    )).toBe(false);
  });
});
