import { describe, expect, it, vi } from 'vitest';
import { clearListDropTargetOnLeave } from '../editor/dnd/listDropEdge.js';

describe('clearListDropTargetOnLeave', () => {
  it('keeps highlight when moving into a child of the row', () => {
    const parent = { contains: vi.fn(() => true) };
    const clear = vi.fn();
    clearListDropTargetOnLeave({
      currentTarget: parent,
      relatedTarget: {},
    }, clear);
    expect(clear).not.toHaveBeenCalled();
  });

  it('clears highlight when leaving the row', () => {
    const parent = { contains: vi.fn(() => false) };
    const clear = vi.fn();
    clearListDropTargetOnLeave({
      currentTarget: parent,
      relatedTarget: {},
    }, clear);
    expect(clear).toHaveBeenCalledWith(null);
  });
});
