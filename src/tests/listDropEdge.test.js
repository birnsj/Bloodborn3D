/**
 * List drop-edge hit zones: Content Browser folder rows need a wide nest-into band
 * so drops nest under the target instead of only reordering between siblings.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CONTENT_BROWSER_NEST_EDGE_RATIO,
  getListDropEdge,
  LIST_DROP_AFTER,
  LIST_DROP_BEFORE,
  LIST_DROP_INTO,
} from '../editor/dnd/listDropEdge.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function fakeRow(top, height) {
  return {
    getBoundingClientRect: () => ({ top, height, bottom: top + height, left: 0, right: 100, width: 100 }),
  };
}

describe('listDropEdge', () => {
  it('uses the middle of the row for nest-into at the Content Browser ratio', () => {
    // 22 px row — matches Content Browser folder rows.
    const el = fakeRow(100, 22);
    const ratio = CONTENT_BROWSER_NEST_EDGE_RATIO;
    expect(ratio).toBeLessThan(0.28);

    expect(getListDropEdge(100 + 22 * 0.05, el, { allowInto: true, edgeRatio: ratio }))
      .toBe(LIST_DROP_BEFORE);
    expect(getListDropEdge(100 + 22 * 0.5, el, { allowInto: true, edgeRatio: ratio }))
      .toBe(LIST_DROP_INTO);
    expect(getListDropEdge(100 + 22 * 0.95, el, { allowInto: true, edgeRatio: ratio }))
      .toBe(LIST_DROP_AFTER);
  });

  it('falls back to before/after when nest-into is disabled', () => {
    const el = fakeRow(0, 100);
    expect(getListDropEdge(40, el, { allowInto: false, edgeRatio: CONTENT_BROWSER_NEST_EDGE_RATIO }))
      .toBe(LIST_DROP_BEFORE);
    expect(getListDropEdge(60, el, { allowInto: false, edgeRatio: CONTENT_BROWSER_NEST_EDGE_RATIO }))
      .toBe(LIST_DROP_AFTER);
  });

  it('wires the Content Browser nest ratio into folder drag-over and drop', () => {
    const src = readFileSync(join(root, 'editor/layout/ContentBrowser.jsx'), 'utf8');
    expect(src).toContain('CONTENT_BROWSER_NEST_EDGE_RATIO');
    expect(src).toContain('edgeRatio: allowInto ? CONTENT_BROWSER_NEST_EDGE_RATIO');
  });
});
