/**
 * Limit on tests that assert on source text. Such a test passes while the feature is broken and fails
 * on a harmless rename, so the number may fall but not rise. "Must not contain X" guards and the
 * static contracts in ALLOW_STATIC are not counted.
 *
 * Over budget? Write a test that calls the code. `npm run test:quality -- --list <file>` marks the
 * tests in your file that count.
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyseTestText, measureTestQuality } from '../../scripts/lib/sourceTextTests.mjs';

const BUDGET = 297;
/** How far the count may fall before the budget has to be lowered to match. */
const SLACK = 5;

const TESTS = path.dirname(fileURLToPath(import.meta.url));
const counted = measureTestQuality(TESTS)
  .filter((row) => !row.static)
  .reduce((total, row) => total + row.srcText - row.prohibited, 0);

describe('source-text test budget', () => {
  it('does not grow', () => {
    expect(counted, 'test behaviour instead of source text (see the top of this file)')
      .toBeLessThanOrEqual(BUDGET);
  });

  it('is lowered when tests are replaced', () => {
    expect(BUDGET - counted, `only ${counted} now, so set BUDGET to ${counted}`).toBeLessThanOrEqual(SLACK);
  });
});

describe('what counts as a source-text test', () => {
  const verdicts = (source) => analyseTestText(source).map((b) => [b.sourceText, b.prohibitedOnly]);

  it('counts a read inside the test, or once at the top of the file', () => {
    expect(verdicts("it('a', () => { expect(read('ui/Menu.jsx')).toContain('Open'); });"))
      .toEqual([[true, false]]);
    expect(verdicts([
      "const menu = read('editor/assets/Menu.jsx');",
      "it('a', () => { expect(menu).toContain('Open'); });",
    ].join('\n'))).toEqual([[true, false]]);
  });

  it('ignores behaviour and shipped data', () => {
    expect(verdicts("it('a', () => { expect(menuLabels()).toContain('Open'); });"))
      .toEqual([[false, false]]);
    expect(verdicts([
      "const level = JSON.parse(readFileSync(file, 'utf8'));",
      "it('a', () => { expect(level.tags).toContain('outdoor'); });",
      "it('b', () => { expect(read('public/assets/registry.json')).toContain('mat_'); });",
    ].join('\n'))).toEqual([[false, false], [false, false]]);
  });

  it('marks a "must not contain" check as a guard', () => {
    expect(verdicts("it('a', () => { expect(read('runtime/A.js')).not.toContain('editor/'); });"))
      .toEqual([[true, true]]);
  });
});
