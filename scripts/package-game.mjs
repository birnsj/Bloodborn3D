#!/usr/bin/env node
/**
 * Dependency-based game packaging.
 *
 *   npm run build && npm run package:game -- --out dist-game
 *   npm run package:game -- --dry-run                     report only, writes nothing
 *   npm run package:game -- --entry ragdoll-test-room     explicit entry level(s); packaged Starting Map becomes that entry
 *                                                        default packaging (no --entry) keeps Game Settings Starting Map
 *   npm run package:game -- --include <assetId|level>     content loaded without a static reference (repeatable)
 *   npm run package:game -- --include-folder "Project Content/Particles"   whole registry folder (repeatable)
 *   options: --out <dir> (default dist-game; any safe folder, not a source / project / system dir)  --dist <dir> (default dist)
 *            --json  --report <file>  --allow-missing (downgrade missing references to warnings)
 *
 * The package holds the standalone player (no editor), the assets reachable from the entry levels through
 * hard references (src/assets/assetDependencies.js), a registry filtered to those assets, and the runtime
 * decoders/fonts. Source assets, the source registry and dist/ are only read. Serve the output from a site
 * root with any static HTTP server, or double-click Play.bat on Windows.
 * See docs/ACCEPTANCE_GAME_PACKAGING.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSafeOutDir, dirBytes, MANIFEST_NAME, preparePackage, writePackage } from './lib/gamePackage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const values = (n) => argv.flatMap((a, i) => (a === `--${n}` && argv[i + 1] ? [argv[i + 1]] : []));
const value = (n, d = null) => values(n)[0] ?? d;

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

async function main() {
  const dryRun = flag('dry-run');
  const outDir = assertSafeOutDir(root, value('out', 'dist-game'), {
    assetsDir: path.join(root, 'public', 'assets'),
  });
  const prepared = await preparePackage({
    root,
    entries: values('entry'),
    includes: values('include'),
    includeFolders: values('include-folder'),
    distDir: value('dist', 'dist'),
  });
  const { plan, buildFiles, project } = prepared;

  const shippedRegistry = new Set(plan.registryIds);
  const excluded = {};
  let excludedBytes = 0;
  for (const a of project.registry.assets) {
    if (shippedRegistry.has(a.id) || !a.path) continue;
    let size = 0;
    try { size = fs.statSync(path.join(project.publicDir, 'assets', a.path)).size; } catch { /* missing doc */ }
    excluded[a.kind] = (excluded[a.kind] || 0) + 1;
    excludedBytes += size;
  }
  const full = dirBytes(path.resolve(root, value('dist', 'dist')));
  const buildBytes = buildFiles.reduce((n, f) => n + fs.statSync(path.join(prepared.dist, ...f.split('/'))).size, 0);

  const report = {
    dryRun,
    out: path.relative(root, outDir).startsWith('..') || path.isAbsolute(path.relative(root, outDir))
      ? outDir
      : path.relative(root, outDir).replace(/\\/g, '/'),
    entries: plan.roots,
    counts: plan.counts,
    assetFiles: plan.files.length,
    buildFiles: buildFiles.length,
    bytes: { assets: plan.bytes, playerCode: buildBytes, fullBuild: full.bytes },
    excludedAssets: { byKind: excluded, bytes: excludedBytes },
    missing: plan.missing,
    warnings: plan.warnings,
    errors: plan.errors,
    ok: plan.ok || flag('allow-missing'),
  };

  if (!plan.ok && flag('allow-missing')) {
    report.warnings = [...report.warnings, ...report.errors.filter((e) => /^Missing reference/.test(e))];
    report.errors = report.errors.filter((e) => !/^Missing reference/.test(e));
    report.ok = report.errors.length === 0;
  }

  let manifest = null;
  if (!dryRun && report.ok) {
    manifest = writePackage({ prepared, out: outDir });
    report.written = { files: manifest.totals.files, bytes: manifest.totals.bytes, manifest: `${report.out}/${MANIFEST_NAME}` };
    const verify = dirBytes(outDir);
    report.written.onDisk = verify;
  }

  if (value('report')) fs.writeFileSync(path.resolve(root, value('report')), `${JSON.stringify(report, null, 2)}\n`);

  if (flag('json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`${dryRun ? 'DRY RUN: ' : ''}package -> ${report.out}`);
    console.log('entry points / roots:');
    for (const r of plan.roots) console.log(`  ${r.name} [${r.id}]  (${r.reason})`);
    console.log(`asset files: ${plan.files.length} (${mb(plan.bytes)}); player code files: ${buildFiles.length} (${mb(buildBytes)})`);
    console.log(`by kind: ${Object.entries(plan.counts).map(([k, n]) => `${k} ${n}`).join(', ')}`);
    console.log(`left out: ${Object.values(excluded).reduce((a, b) => a + b, 0)} registry assets, ${mb(excludedBytes)} (${Object.entries(excluded).map(([k, n]) => `${k} ${n}`).join(', ')})`);
    console.log(`full production build (dist/): ${mb(full.bytes)} in ${full.files} files`);
    if (report.written) {
      console.log(`package written: ${report.written.files} files, ${mb(report.written.bytes)} (${(100 - (report.written.bytes / full.bytes) * 100).toFixed(1)}% smaller than dist/)`);
      console.log('To play: double-click Play.bat in the package folder.');
    }
    for (const w of report.warnings) console.log(`WARNING: ${w}`);
    for (const e of report.errors) console.log(`ERROR: ${e}`);
    if (!report.ok) console.log('Nothing was written.');
  }
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => { console.error(err?.message || err); process.exit(2); });
