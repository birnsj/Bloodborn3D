/**
 * Test-quality metric: how many `it()` / `test()` blocks assert on source text.
 *
 * A block is "source-text" when its body reads a file (readFileSync / readSrc / read(...) helper)
 * and asserts with toContain / toMatch / not.toContain on that text. Architecture, boundary and
 * security checks are legitimate static tests; they are tagged via ALLOW_STATIC below so the
 * report separates them from tests that merely mirror implementation strings.
 *
 * Usage: node scripts/test-quality-report.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const TESTS = process.env.TESTS_DIR ? path.resolve(process.env.TESTS_DIR) : path.join(ROOT, 'src', 'tests');

/** Static contracts we keep on purpose (layer rules, forbidden imports, secrets, budgets). */
const ALLOW_STATIC = new Set([
  'architectureBoundaries.test.js',
  'fileSizeBudget.test.js',
  'standalonePlayer.test.js',
  'assetDependencies.test.js',
  'noPanelHoverHelp.test.js',
]);

const READ_RE = /readFileSync\(|readSrc\(|\bread\(['"`]|readText\(|source\(/;
const ASSERT_TEXT_RE = /toContain\(|toMatch\(|toMatchSnapshot\(/;
const READ_CALL_RE = /(?:readFileSync|readSrc|readText|read)\(([^)]*)\)/g;

/**
 * A block is source-text only when it reads a *code or doc text* file. Reads of registry /
 * level / asset JSON are data-contract tests (the assertion is on shipped data, not on how
 * the implementation is spelled), so they do not count.
 */
function readsSourceText(block) {
  let m;
  READ_CALL_RE.lastIndex = 0;
  while ((m = READ_CALL_RE.exec(block))) {
    const arg = m[1];
    if (/\.json['"`]/.test(arg) || /public\/|assets\//.test(arg) && !/\.md['"`]/.test(arg)) continue;
    return true;
  }
  return false;
}

function listTests(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listTests(p));
    else if (/\.test\.(js|jsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Split a file into top-level `it(` / `test(` blocks by brace matching from each call. */
function blocks(text) {
  const res = [];
  const re = /\b(?:it|test)(?:\.each\([^)]*\))?\(\s*(['"`])/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index;
    const open = text.indexOf('{', text.indexOf('=>', start));
    if (open < 0) continue;
    let depth = 0;
    let i = open;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) break; }
    }
    res.push(text.slice(start, i + 1));
  }
  return res;
}

/** `--list <file>` prints the source-text test names of one test file. */
const listIdx = process.argv.indexOf('--list');
if (listIdx > 0) {
  const target = process.argv[listIdx + 1];
  const file = listTests(TESTS).find((f) => path.basename(f) === target || path.basename(f) === `${target}.test.js`);
  const text = fs.readFileSync(file, 'utf8');
  const fileReads = READ_RE.test(text);
  for (const b of blocks(text)) {
    const name = /\b(?:it|test)\(\s*(['"`])((?:(?!\1).)*)\1/.exec(b)?.[2];
    const flagged = fileReads && readsSourceText(b) && ASSERT_TEXT_RE.test(b);
    console.log(`${flagged ? 'SRC ' : '    '}${name}`);
  }
  process.exit(0);
}

const rows = [];
let totalIt = 0;
for (const file of listTests(TESTS)) {
  const name = path.basename(file);
  const text = fs.readFileSync(file, 'utf8');
  // Helper-defined readers count for the whole file (e.g. `const read = (rel) => fs.readFileSync`).
  const fileReads = READ_RE.test(text);
  const bs = blocks(text);
  totalIt += bs.length;
  let srcText = 0;
  let prohibited = 0;
  for (const b of bs) {
    if (fileReads && readsSourceText(b) && ASSERT_TEXT_RE.test(b)) {
      srcText++;
      // Only "must not contain X" assertions: a prohibited-pattern guard (spend, shell, import).
      if (!ASSERT_TEXT_RE.test(b.replace(/\.not\.(toContain|toMatch)\(/g, ''))) prohibited++;
    }
  }
  rows.push({ name, tests: bs.length, srcText, prohibited, static: ALLOW_STATIC.has(name) });
}

const srcTextAll = rows.reduce((a, r) => a + r.srcText, 0);
const srcTextStatic = rows.filter((r) => r.static).reduce((a, r) => a + r.srcText, 0);
const files = rows.filter((r) => r.srcText > 0).length;
const summary = {
  testFiles: rows.length,
  testBlocks: totalIt,
  sourceTextBlocks: srcTextAll,
  sourceTextBlocksAllowedStatic: srcTextStatic,
  sourceTextBlocksReplaceable: srcTextAll - srcTextStatic,
  prohibitedPatternGuards: rows.reduce((a, r) => a + r.prohibited, 0),
  positiveSourceTextBlocks: srcTextAll - rows.reduce((a, r) => a + r.prohibited, 0),
  filesWithSourceText: files,
};
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ summary, top: rows.sort((a, b) => b.srcText - a.srcText).slice(0, 25) }, null, 2));
} else {
  console.log(summary);
  console.log('Top files by source-text blocks:');
  for (const r of rows.sort((a, b) => b.srcText - a.srcText).slice(0, 25)) {
    console.log(`${String(r.srcText).padStart(3)} / ${String(r.tests).padStart(3)}  ${r.name}${r.static ? '  (static contract, kept)' : ''}`);
  }
}
