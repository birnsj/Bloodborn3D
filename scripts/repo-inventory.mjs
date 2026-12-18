#!/usr/bin/env node
/**
 * Repository storage inventory (read-only). Separates the working tree from git history and from
 * local-only data, so "the repo is big" can be answered with numbers.
 *
 *   npm run repo:inventory [-- --json]
 *
 * Sections: tracked files by area, largest tracked files, byte-identical duplicates (>100 KB; reported only,
 * asset ids must never change so none are removed), ignored data on disk (staging, dist, node_modules) and
 * git object storage. Nothing is deleted, moved or rewritten.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const asJson = process.argv.includes('--json');
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const MB = 1048576;
const mb = (n) => Math.round((n / MB) * 10) / 10;

const tracked = git('ls-files', '-z').split('\0').filter(Boolean);
const files = [];
const byArea = {};
for (const rel of tracked) {
  let size = 0;
  try { size = fs.statSync(path.join(root, rel)).size; } catch { continue; }
  files.push({ rel, size });
  const parts = rel.split('/');
  const depth = rel.startsWith('public/assets/') ? 3 : rel.startsWith('public/') ? 2 : 1;
  const area = parts.slice(0, Math.min(depth, parts.length - 1) || 1).join('/') || parts[0];
  byArea[area] = (byArea[area] || 0) + size;
}

const hashes = new Map();
const duplicates = [];
for (const f of files) {
  if (f.size < 100 * 1024) continue;
  const h = crypto.createHash('sha1').update(fs.readFileSync(path.join(root, f.rel))).digest('hex');
  if (hashes.has(h)) duplicates.push({ file: f.rel, sameAs: hashes.get(h), size: f.size });
  else hashes.set(h, f.rel);
}

function dirSize(p) {
  let total = 0;
  try {
    const st = fs.statSync(p);
    if (st.isFile()) return st.size;
    for (const e of fs.readdirSync(p)) total += dirSize(path.join(p, e));
  } catch { /* unreadable entries are skipped */ }
  return total;
}
const ignored = git('status', '--ignored', '--porcelain').split('\n').filter((l) => l.startsWith('!!'))
  .map((l) => l.slice(3).replace(/\/$/, ''))
  .map((rel) => ({ rel, size: dirSize(path.join(root, rel)) }))
  .filter((e) => e.size > 0)
  .sort((a, b) => b.size - a.size);

const objects = Object.fromEntries(git('count-objects', '-v').trim().split('\n').map((l) => l.split(': ')));

const report = {
  trackedFiles: tracked.length,
  trackedMB: mb(files.reduce((n, f) => n + f.size, 0)),
  byAreaMB: Object.fromEntries(Object.entries(byArea).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => [k, mb(v)])),
  largestTracked: files.sort((a, b) => b.size - a.size).slice(0, 15).map((f) => ({ file: f.rel, MB: mb(f.size) })),
  duplicateContent: { files: duplicates.length, MB: mb(duplicates.reduce((n, d) => n + d.size, 0)), examples: duplicates.slice(0, 10) },
  ignoredOnDiskMB: ignored.slice(0, 14).map((e) => ({ path: e.rel, MB: mb(e.size) })),
  git: { packMB: mb(Number(objects['size-pack']) * 1024), looseMB: mb(Number(objects.size) * 1024), objects: Number(objects['in-pack']) + Number(objects.count) },
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`tracked: ${report.trackedFiles} files, ${report.trackedMB} MB (working tree, authored content)`);
  console.log('by area (MB):'); for (const [k, v] of Object.entries(report.byAreaMB)) console.log(`  ${String(v).padStart(7)}  ${k}`);
  console.log('largest tracked:'); for (const f of report.largestTracked) console.log(`  ${String(f.MB).padStart(7)}  ${f.file}`);
  console.log(`byte-identical duplicates >100 KB: ${report.duplicateContent.files} files, ${report.duplicateContent.MB} MB (report only)`);
  console.log('ignored / local-only on disk (MB):'); for (const e of report.ignoredOnDiskMB) console.log(`  ${String(e.MB).padStart(7)}  ${e.path}`);
  console.log(`git history: pack ${report.git.packMB} MB, loose ${report.git.looseMB} MB, ${report.git.objects} objects (history is never rewritten)`);
}
