/**
 * Finds `it()` / `test()` blocks that assert on source or doc text instead of behaviour.
 * Shared by `npm run test:quality` and the budget in `src/tests/testQualityBudget.test.js`.
 *
 * A block counts when it asserts with toContain / toMatch and either reads a code or doc file
 * itself, or asserts on a variable that was filled from one elsewhere in the test file.
 * Reads of registry / level / asset JSON are data-contract tests and do not count.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Static contracts kept on purpose (layer rules, forbidden imports, secrets, budgets). */
export const ALLOW_STATIC = new Set([
  'architectureBoundaries.test.js',
  'fileSizeBudget.test.js',
  'standalonePlayer.test.js',
  'assetDependencies.test.js',
  'noPanelHoverHelp.test.js',
  // Its fixtures are source text written out as strings.
  'testQualityBudget.test.js',
]);

const ASSERT_TEXT_RE = /toContain\(|toMatch\(|toMatchSnapshot\(/;
/** Reader names used across the tests; file-local wrappers are added per file. */
const BASE_READERS = ['readFileSync', 'readFile', 'readSrc', 'readText', 'read'];

/** Names of file-local functions (and imported `…Source` helpers) that return file text. */
function readerNames(text) {
  const names = new Set(BASE_READERS);
  const wrappers = /(?:const|function)\s+(\w+)\s*(?:=\s*(?:async\s*)?)?\([^)]*\)\s*(?:=>)?\s*\{?[^;{}]{0,120}?readFileSync\(/g;
  for (const m of text.matchAll(wrappers)) names.add(m[1]);
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*Source\.js['"]/g)) {
    for (const name of m[1].split(',')) if (name.trim()) names.add(name.trim());
  }
  return names;
}

/** True for a read of code or docs; false for shipped JSON data. */
function isSourceArgument(arg) {
  // A code or doc extension wins: `editor/assets/X.jsx` is source even though the path says assets.
  if (/\.(mjs|jsx?|css|html|md)\b/.test(arg)) return true;
  return !/\.json\b|public\/|assets\//.test(arg);
}

/** Read calls that return text, skipping ones parsed straight into data. */
function sourceReads(text, callRe) {
  return [...text.matchAll(callRe)].filter((m) => isSourceArgument(m[2])
    && !/JSON\.parse\(\s*(?:await\s+)?(?:fs\.(?:promises\.)?)?$/.test(text.slice(Math.max(0, m.index - 60), m.index)));
}

/** `const menu = read('…')` anywhere in the file makes `menu` a source-text variable. */
function sourceVariables(text, callRe) {
  const names = new Set();
  for (const m of sourceReads(text, callRe)) {
    const before = text.slice(Math.max(0, m.index - 80), m.index);
    const assigned = /(\w+)\s*=\s*(?:await\s+)?(?:fs\.(?:promises\.)?)?$/.exec(before);
    if (assigned) names.add(assigned[1]);
  }
  return names;
}

/** Split a file into `it(` / `test(` blocks by brace matching from each call. */
export function testBlocks(text) {
  const out = [];
  const re = /\b(?:it|test)(?:\.each\([^)]*\))?\(\s*(['"`])/g;
  let m;
  while ((m = re.exec(text))) {
    const open = text.indexOf('{', text.indexOf('=>', m.index));
    if (open < 0) continue;
    let depth = 0;
    let i = open;
    for (; i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') { depth -= 1; if (!depth) break; }
    }
    out.push(text.slice(m.index, i + 1));
  }
  return out;
}

/** @returns {{ name: string, block: string, sourceText: boolean, prohibitedOnly: boolean }[]} */
export function analyseTestText(text) {
  const callRe = new RegExp(`\\b(${[...readerNames(text)].join('|')})\\(([^;\\n]*)`, 'g');
  const variables = sourceVariables(text, callRe);
  const onVariable = variables.size
    ? new RegExp(`expect\\(\\s*(?:${[...variables].join('|')})\\b[^;]*?\\)\\s*(?:\\.not)?\\s*\\.to(?:Contain|Match)\\(`)
    : null;
  return testBlocks(text).map((block) => {
    const readsHere = sourceReads(block, callRe).length > 0;
    const sourceText = (readsHere && ASSERT_TEXT_RE.test(block)) || Boolean(onVariable?.test(block));
    return {
      name: /\b(?:it|test)(?:\.each\([^)]*\))?\(\s*(['"`])((?:(?!\1).)*)\1/.exec(block)?.[2] || '',
      block,
      sourceText,
      // Only "must not contain X" assertions: a guard against a forbidden pattern.
      prohibitedOnly: sourceText && !ASSERT_TEXT_RE.test(block.replace(/\.not\.(toContain|toMatch)\(/g, '')),
    };
  });
}

export function listTestFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTestFiles(full));
    else if (/\.test\.(js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** One row per test file under `dir`. */
export function measureTestQuality(dir) {
  return listTestFiles(dir).map((file) => {
    const name = path.basename(file);
    const blocks = analyseTestText(fs.readFileSync(file, 'utf8'));
    return {
      name,
      tests: blocks.length,
      srcText: blocks.filter((b) => b.sourceText).length,
      prohibited: blocks.filter((b) => b.prohibitedOnly).length,
      static: ALLOW_STATIC.has(name),
    };
  });
}
