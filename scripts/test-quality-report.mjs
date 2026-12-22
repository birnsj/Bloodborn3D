/**
 * Test-quality report: how many `it()` / `test()` blocks assert on source text instead of behaviour.
 * The counting lives in `scripts/lib/sourceTextTests.mjs`; `src/tests/testQualityBudget.test.js`
 * keeps the number from growing.
 *
 * Usage: node scripts/test-quality-report.mjs [--json] [--list <test file>]
 * `TESTS_DIR=<path>` measures another checkout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyseTestText, listTestFiles, measureTestQuality } from './lib/sourceTextTests.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TESTS = process.env.TESTS_DIR ? path.resolve(process.env.TESTS_DIR) : path.join(ROOT, 'src', 'tests');

/** `--list <file>` prints one test file's test names, marking the source-text ones. */
const listIdx = process.argv.indexOf('--list');
if (listIdx > 0) {
  const target = process.argv[listIdx + 1];
  const file = listTestFiles(TESTS)
    .find((f) => path.basename(f) === target || path.basename(f) === `${target}.test.js`);
  if (!file) {
    console.error(`No test file called ${target}`);
    process.exit(1);
  }
  for (const b of analyseTestText(fs.readFileSync(file, 'utf8'))) {
    console.log(`${b.sourceText ? (b.prohibitedOnly ? 'GUARD ' : 'SRC   ') : '      '}${b.name}`);
  }
  process.exit(0);
}

const rows = measureTestQuality(TESTS);
const sum = (key, keep = () => true) => rows.filter(keep).reduce((total, row) => total + row[key], 0);
const replaceable = sum('srcText', (r) => !r.static);
const guards = sum('prohibited', (r) => !r.static);
const summary = {
  testFiles: rows.length,
  testBlocks: sum('tests'),
  sourceTextBlocks: sum('srcText'),
  sourceTextBlocksAllowedStatic: sum('srcText', (r) => r.static),
  prohibitedPatternGuards: guards,
  budgetedSourceTextBlocks: replaceable - guards,
  filesWithSourceText: rows.filter((r) => r.srcText > 0).length,
};
const top = rows.sort((a, b) => b.srcText - a.srcText).slice(0, 25);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ summary, top }, null, 2));
} else {
  console.log(summary);
  console.log('Top files by source-text blocks:');
  for (const r of top) {
    console.log(`${String(r.srcText).padStart(3)} / ${String(r.tests).padStart(3)}  ${r.name}${r.static ? '  (static contract, kept)' : ''}`);
  }
}
