/**
 * One packaging run: production build, then the existing package writer.
 * Destination files are replaced only after both steps succeed.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertOutDirWritable,
  assertSafeOutDir,
  MANIFEST_NAME,
  preparePackage,
  writePackage,
} from './gamePackage.mjs';

export function viteBuildEntry(root) {
  return path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');
}

/** Run `vite build` without a shell. */
export function runViteProductionBuild(root, { onLog } = {}) {
  const viteJs = viteBuildEntry(root);
  if (!fs.existsSync(viteJs)) {
    return Promise.reject(new Error('Vite is not installed. Run npm install, then try Package Game again.'));
  }
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [viteJs, 'build'], {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });
    let stderr = '';
    const take = (chunk) => {
      const text = String(chunk || '');
      if (!text) return;
      onLog?.(text);
    };
    child.stdout?.on('data', take);
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk || '');
      take(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `Production build failed (exit ${code}).`));
    });
  });
}

/**
 * @param {{
 *   root: string,
 *   outDir: string,
 *   assetsDir?: string|null,
 *   projectDir?: string|null,
 *   distDir?: string,
 *   entries?: string[],
 *   runBuild?: (root: string, opts?: { onLog?: (text: string) => void }) => Promise<void>,
 *   onProgress?: (stage: string, message: string) => void,
 * }} opts
 */
export async function runPackageGameJob({
  root,
  outDir,
  assetsDir = null,
  projectDir = null,
  distDir = 'dist',
  entries = [],
  runBuild = runViteProductionBuild,
  onProgress,
} = {}) {
  const report = (stage, message) => onProgress?.(stage, message);
  const out = assertSafeOutDir(root, outDir, { assetsDir, projectDir });
  assertOutDirWritable(out);

  report('building', 'Building the player…');
  await runBuild(root, {
    onLog: (text) => {
      const line = String(text).trim().split(/\r?\n/).filter(Boolean).at(-1);
      if (line) report('building', line);
    },
  });

  report('planning', 'Collecting the files this game needs…');
  const prepared = await preparePackage({
    root,
    entries,
    distDir,
    assetsDir,
  });
  if (!prepared.plan.ok) {
    const err = new Error(prepared.plan.errors.join('\n') || 'Packaging could not plan this game.');
    err.code = 'PACKAGE_PLAN_FAILED';
    err.errors = prepared.plan.errors;
    throw err;
  }

  report('writing', 'Writing the game package…');
  const manifest = writePackage({ prepared, out });
  report('done', `Package written to ${out}`);
  return {
    ok: true,
    out,
    startingMap: prepared.project.settings.startingMap,
    files: manifest.totals.files,
    bytes: manifest.totals.bytes,
    manifest: path.join(out, MANIFEST_NAME),
    warnings: prepared.plan.warnings,
  };
}
