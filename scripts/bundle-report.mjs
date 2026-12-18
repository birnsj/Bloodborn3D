#!/usr/bin/env node
/**
 * Initial-download report for the production build: for each HTML entry, the entry script,
 * its modulepreloads and stylesheets (raw + gzip bytes), plus every chunk that is NOT part of
 * any entry's initial load (loaded on demand). Run after `npm run build`.
 *
 *   node scripts/bundle-report.mjs [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const asJson = process.argv.includes('--json');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/ is missing: run `npm run build` first.');
  process.exit(1);
}

const sizeOf = (rel) => {
  const file = path.join(dist, rel.replace(/^\//, ''));
  const buf = fs.readFileSync(file);
  return { file: rel.replace(/^\//, ''), raw: buf.length, gzip: zlib.gzipSync(buf, { level: 9 }).length };
};

function initial(htmlName) {
  const html = fs.readFileSync(path.join(dist, htmlName), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const files = [...new Set(refs)].map(sizeOf);
  return {
    entry: htmlName,
    files,
    raw: files.reduce((n, f) => n + f.raw, 0),
    gzip: files.reduce((n, f) => n + f.gzip, 0),
    js: files.filter((f) => f.file.endsWith('.js')).reduce((n, f) => n + f.raw, 0),
    jsGzip: files.filter((f) => f.file.endsWith('.js')).reduce((n, f) => n + f.gzip, 0),
  };
}

const entries = ['index.html', 'player.html', 'play-window.html'].filter((h) => fs.existsSync(path.join(dist, h))).map(initial);
const initialSet = new Set(entries.flatMap((e) => e.files.map((f) => f.file)));
const all = fs.readdirSync(path.join(dist, 'assets')).filter((f) => /\.(js|css)$/.test(f)).map((f) => sizeOf(`/assets/${f}`));
const deferred = all.filter((f) => !initialSet.has(f.file)).sort((a, b) => b.raw - a.raw);

const report = {
  entries: entries.map(({ files, ...rest }) => ({ ...rest, fileCount: files.length })),
  largestInitial: entries[0].files.slice().sort((a, b) => b.raw - a.raw).slice(0, 6),
  deferred: { count: deferred.length, raw: deferred.reduce((n, f) => n + f.raw, 0), gzip: deferred.reduce((n, f) => n + f.gzip, 0), files: deferred.slice(0, 12) },
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
  for (const e of report.entries) {
    console.log(`${e.entry}: ${e.fileCount} files, JS ${kb(e.js)} (gzip ${kb(e.jsGzip)}), total incl. CSS ${kb(e.raw)} (gzip ${kb(e.gzip)})`);
  }
  console.log(`on-demand chunks: ${report.deferred.count}, ${kb(report.deferred.raw)} (gzip ${kb(report.deferred.gzip)})`);
  for (const f of report.deferred.files) console.log(`  ${f.file}  ${kb(f.raw)} (gzip ${kb(f.gzip)})`);
}
