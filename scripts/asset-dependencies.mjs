#!/usr/bin/env node
/**
 * Asset dependency report for one project (reads files, writes nothing).
 *
 *   npm run assets:deps                      summary, dangling references, Engine → Project violations
 *   npm run assets:deps -- --unused          Project Content nothing uses (candidates to remove)
 *   npm run assets:deps -- --closure <level> everything a level needs, with file paths (packaging)
 *   npm run assets:deps -- --who <assetId>   what uses / is used by one asset
 *   options: --assets <dir> (default public/assets)  --json  --strict (exit 1 on dangling / violations)
 *
 * Same graph as the editor's Find References window (`src/assets/assetDependencies.js`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAssetReferences } from '../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex, nodeReport } from '../src/assets/assetDependencies.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const assetsDir = path.resolve(root, value('assets') || 'public/assets');
const registry = JSON.parse(fs.readFileSync(path.join(assetsDir, 'registry.json'), 'utf8'));
const graph = await scanAssetReferences({
  registry,
  assetsDir,
  charactersDir: path.join(root, 'public', 'characters'),
  animationsDir: path.join(root, 'public', 'animations'),
});
const index = createDependencyIndex(graph);
const pathOf = new Map((registry.assets || []).map((a) => [a.id, a.path]));
const label = (id) => `${index.node(id)?.name || id} [${id}]`;
const out = (data, text) => console.log(flag('json') ? JSON.stringify(data, null, 2) : text);

if (value('who')) {
  const r = nodeReport(index, value('who'));
  out(
    { id: r.id, usedBy: r.usedBy.map((d) => d.id), uses: r.uses.map((d) => d.id), missing: r.missing.map((d) => d.id) },
    [
      label(r.id),
      `used by (${r.usedBy.length}): ${r.usedBy.map((d) => `${d.node?.name || d.id}${d.count > 1 ? ` x${d.count}` : ''}`).join(', ') || '-'}`,
      `uses (${r.uses.length}): ${r.uses.map((d) => d.node?.name || d.id).join(', ') || '-'}`,
      `missing (${r.missing.length}): ${r.missing.map((d) => d.id).join(', ') || '-'}`,
    ].join('\n'),
  );
} else if (value('closure')) {
  const want = value('closure').toLowerCase();
  const level = graph.nodes.find((n) => n.kind === 'level'
    && [n.id, n.file, n.name].some((v) => String(v || '').toLowerCase() === want));
  if (!level) {
    console.error(`No level matches "${value('closure')}"`);
    process.exit(2);
  }
  const { ids, missing } = index.closure([level.id]);
  const files = [...ids].map((id) => ({ id, kind: index.node(id)?.kind, path: pathOf.get(id) || null }));
  out({ level: level.id, files, missing }, [
    `${label(level.id)} needs ${ids.size} item(s):`,
    ...files.map((f) => `  ${String(f.kind).padEnd(10)} ${f.path || f.id}`),
    ...(missing.length ? [`MISSING: ${missing.join(', ')}`] : []),
  ].join('\n'));
  if (missing.length && flag('strict')) process.exitCode = 1;
} else if (flag('unused')) {
  const unused = index.unused();
  out(unused.map((n) => n.id), [
    `${unused.length} Project Content asset(s) nothing uses:`,
    ...unused.map((n) => `  ${n.kind.padEnd(10)} ${n.name}  [${n.id}]`),
  ].join('\n'));
} else {
  const s = index.summary();
  const dangling = index.allMissing();
  const violations = index.scopeViolations();
  out({ summary: s, dangling, violations }, [
    `${s.nodes} nodes, ${s.edges} links, ${s.missing} dangling, ${s.unreadable} unreadable documents`,
    `by kind: ${Object.entries(s.byKind).map(([k, n]) => `${k} ${n}`).join(', ')}`,
    '',
    `Dangling references (${dangling.length}):`,
    ...dangling.map((m) => `  ${label(m.from)} -> ${m.to} (${m.labels.join(', ')})`),
    '',
    `Engine Content depending on Project Content (${violations.length}):`,
    ...violations.map((v) => `  ${v.fromName} -> ${v.toName} (${v.keys.join(', ')})`),
  ].join('\n'));
  if (flag('strict') && (dangling.length || violations.length || s.unreadable)) process.exitCode = 1;
}
