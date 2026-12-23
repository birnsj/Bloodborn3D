/**
 * Selecting an actor or asset brings the Details dock tab forward.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  activateDetailsTab,
  detailsFocusKey,
} from '../editor/layout/focusDetailsOnSelection.js';

function fakePanel() {
  return { api: { setActive: vi.fn() } };
}

describe('focus Details on selection', () => {
  it('builds a key only while an actor or asset is selected', () => {
    expect(detailsFocusKey([], null)).toBe('');
    expect(detailsFocusKey(['wall_n'], null)).toBe('actor:wall_n|asset:');
    expect(detailsFocusKey([], 'tex_studio')).toBe('actor:|asset:tex_studio');
    expect(detailsFocusKey(['wall_n', 'wall_s'], 'mat_stone')).toBe('actor:wall_n,wall_s|asset:mat_stone');
  });

  it('activates the open Details tab', () => {
    const details = fakePanel();
    const api = {
      getPanel: (id) => (id === 'details' ? details : null),
    };
    expect(activateDetailsTab(api)).toBe(true);
    expect(details.api.setActive).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a dock api', () => {
    expect(activateDetailsTab(null)).toBe(false);
  });
});
