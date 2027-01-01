/**
 * Consolidation C2 — architectural boundary regression.
 * Detects core→runtime/editor and runtime→editor imports (direct + transitive),
 * plus relative-import cycles. No external dependency-analysis package.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = ROOT;

/** Strip block and line comments so JSDoc / disabled imports do not count. */
export function stripJsComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * Collect relative ESM (and CommonJS require) import specs from source text.
 * Handles multiline `from`, side-effect imports, dynamic `import()`, and `require()`.
 */
export function extractRelativeImportSpecs(text) {
  const code = stripJsComments(text);
  const specs = [];
  const seen = new Set();
  const push = (spec) => {
    if (!spec || !spec.startsWith('.') || seen.has(spec)) return;
    seen.add(spec);
    specs.push(spec);
  };

  // import/export … from '…' (allows newlines between import and from)
  const fromRe = /\b(?:import|export)\s+[\s\S]*?\bfrom\s*['"](\.[^'"]+)['"]/g;
  let m;
  while ((m = fromRe.exec(code))) push(m[1]);

  // import './side-effect.js'
  const sideRe = /\bimport\s*['"](\.[^'"]+)['"]/g;
  while ((m = sideRe.exec(code))) push(m[1]);

  // import('./dynamic.js') / import( "./x" )
  const dynRe = /\bimport\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;
  while ((m = dynRe.exec(code))) push(m[1]);

  // require('./cjs.js') — rare in this repo; still a real edge if present
  const reqRe = /\brequire\s*\(\s*['"](\.[^'"]+)['"]\s*\)/g;
  while ((m = reqRe.exec(code))) push(m[1]);

  return specs;
}

/** Package (non-relative) import specifiers; comments are stripped so JSDoc types don't count. */
export function extractBareImportSpecs(text) {
  const code = stripJsComments(text);
  const specs = new Set();
  const res = [
    /\b(?:import|export)\s+[\s\S]*?\bfrom\s*['"]([^.'"][^'"]*)['"]/g,
    /\bimport\s*['"]([^.'"][^'"]*)['"]/g,
    /\bimport\s*\(\s*['"]([^.'"][^'"]*)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^.'"][^'"]*)['"]\s*\)/g,
  ];
  for (const re of res) {
    let m;
    while ((m = re.exec(code))) specs.add(m[1]);
  }
  return [...specs];
}

function listJsFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listJsFiles(full));
    else if (/\.(js|jsx|mjs|cjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function resolveImport(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    path.join(base, 'index.js'),
    path.join(base, 'index.jsx'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return path.normalize(c);
  }
  return null;
}

function collectImports(file) {
  const text = fs.readFileSync(file, 'utf8');
  return extractRelativeImportSpecs(text)
    .map((spec) => resolveImport(file, spec))
    .filter(Boolean);
}

function layerOf(file) {
  const rel = path.relative(SRC, file).replace(/\\/g, '/');
  if (rel.startsWith('core/')) return 'core';
  if (rel.startsWith('runtime/')) return 'runtime';
  if (rel.startsWith('editor/')) return 'editor';
  return 'other';
}

function walkTransitive(entryFiles, { stopLayers = [] } = {}) {
  const seen = new Set();
  const queue = [...entryFiles];
  const edges = [];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const layer = layerOf(file);
    if (stopLayers.includes(layer) && !entryFiles.includes(file)) continue;
    for (const dep of collectImports(file)) {
      edges.push([file, dep]);
      if (!seen.has(dep)) queue.push(dep);
    }
  }
  return { seen, edges };
}

/**
 * DFS cycle detector on the relative-import graph.
 * @param {string[]} files absolute paths that form the node set
 * @param {(file: string) => string[]} [getDeps] defaults to collectImports
 * @returns {string[][]} each cycle as a list of repo-relative paths (closing node repeated)
 */
export function findRelativeImportCycles(files, getDeps = collectImports) {
  const fileSet = new Set(files.map((f) => path.normalize(f)));
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map();
  const cycles = [];

  function dfs(u, stack) {
    color.set(u, GRAY);
    stack.push(u);
    for (const v of getDeps(u)) {
      const norm = path.normalize(v);
      if (!fileSet.has(norm)) continue;
      const state = color.get(norm) ?? WHITE;
      if (state === GRAY) {
        const i = stack.indexOf(norm);
        if (i >= 0) {
          cycles.push([...stack.slice(i), norm].map((f) => rel(f)));
        }
      } else if (state === WHITE) {
        dfs(norm, stack);
      }
    }
    stack.pop();
    color.set(u, BLACK);
  }

  for (const file of fileSet) {
    if ((color.get(file) ?? WHITE) === WHITE) dfs(file, []);
  }
  return cycles;
}

function rel(file) {
  return path.relative(SRC, file).replace(/\\/g, '/');
}

describe('architecture boundaries (C2)', () => {
  const coreFiles = listJsFiles(path.join(SRC, 'core'));
  const runtimeFiles = listJsFiles(path.join(SRC, 'runtime'));

  it('extractRelativeImportSpecs sees multiline, dynamic, require; ignores comments', () => {
    const specs = extractRelativeImportSpecs(`
      import {
        foo,
      } from './multi.js';
      import './side.js';
      const mod = await import('./dyn.js');
      export { bar } from './reexport.js';
      const cjs = require('./cjs.js');
      // import './commented.js';
      /* import './block.js'; */
    `);
    expect(specs.sort()).toEqual(['./cjs.js', './dyn.js', './multi.js', './reexport.js', './side.js']);
  });

  it('findRelativeImportCycles reports a simple A→B→A cycle', () => {
    const a = path.join(SRC, '__cycle_a__.js');
    const b = path.join(SRC, '__cycle_b__.js');
    const deps = new Map([
      [path.normalize(a), [path.normalize(b)]],
      [path.normalize(b), [path.normalize(a)]],
    ]);
    const cycles = findRelativeImportCycles([a, b], (f) => deps.get(path.normalize(f)) || []);
    expect(cycles.length).toBe(1);
    expect(cycles[0]).toEqual(['__cycle_a__.js', '__cycle_b__.js', '__cycle_a__.js']);
  });

  it('core must not import runtime or editor (direct)', () => {
    const violations = [];
    for (const file of coreFiles) {
      for (const dep of collectImports(file)) {
        const layer = layerOf(dep);
        if (layer === 'runtime' || layer === 'editor') {
          violations.push(`${rel(file)} → ${rel(dep)}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('runtime must not import editor (direct)', () => {
    const violations = [];
    for (const file of runtimeFiles) {
      for (const dep of collectImports(file)) {
        if (layerOf(dep) === 'editor') {
          violations.push(`${rel(file)} → ${rel(dep)}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('core transitive closure stays out of runtime/editor', () => {
    const { edges } = walkTransitive(coreFiles);
    const violations = edges
      .filter(([, to]) => {
        const layer = layerOf(to);
        return layer === 'runtime' || layer === 'editor';
      })
      .map(([from, to]) => `${rel(from)} → ${rel(to)}`);
    expect(violations).toEqual([]);
  });

  it('runtime transitive closure stays out of editor', () => {
    const { edges } = walkTransitive(runtimeFiles);
    const violations = edges
      .filter(([, to]) => layerOf(to) === 'editor')
      .map(([from, to]) => `${rel(from)} → ${rel(to)}`);
    expect(violations).toEqual([]);
  });

  it('extractBareImportSpecs ignores comments and finds real package imports', () => {
    const specs = extractBareImportSpecs(`
      /** @param {import('three').BufferGeometry} g */
      // import * as THREE from 'three';
      import * as THREE from 'three';
      import { a } from './rel.js';
      const r = await import('@dimforge/rapier3d-compat');
    `);
    expect(specs.sort()).toEqual(['@dimforge/rapier3d-compat', 'three']);
  });

  it('engine-neutral layers never reach Three.js, React or Rapier (transitive)', () => {
    // AGENTS.md: core/components/serialization/rules/geometry stay engine-neutral. Direct
    // imports were always clean; this walks the whole closure, including the runtime/ helper
    // modules they depend on, so a pure module cannot quietly grow a Three.js import.
    const neutralDirs = ['core', 'components', 'serialization', 'rules', 'geometry'];
    const entries = neutralDirs.flatMap((d) => listJsFiles(path.join(SRC, d)));
    expect(entries.length).toBeGreaterThan(0);
    const { seen } = walkTransitive(entries);
    const banned = /^(three|react|react-dom|@dimforge)(\/|$)/;
    const violations = [];
    for (const file of seen) {
      const bad = extractBareImportSpecs(fs.readFileSync(file, 'utf8')).filter((s) => banned.test(s));
      if (bad.length) violations.push(`${rel(file)} imports ${bad.join(', ')}`);
    }
    expect(violations).toEqual([]);
  });

  it('engine-neutral layers never import runtime or editor (direct + transitive)', () => {
    // Moved out of runtime/ on 2026-12-11: surfaces, brushBoolean, uvMapping, wallOpenings and
    // wallEndpoints are pure math/data and live in geometry/. Anything new that the neutral
    // layers need from Three.js-land has to be an adapter in runtime/, injected from above.
    const neutralDirs = ['core', 'components', 'serialization', 'rules', 'geometry'];
    const entries = neutralDirs.flatMap((d) => listJsFiles(path.join(SRC, d)));
    expect(entries.length).toBeGreaterThan(0);
    const { edges } = walkTransitive(entries);
    const violations = edges
      .filter(([, to]) => {
        const layer = layerOf(to);
        return layer === 'runtime' || layer === 'editor';
      })
      .map(([from, to]) => `${rel(from)} → ${rel(to)}`);
    expect(violations).toEqual([]);
  });

  it('World imports post-processing normalization from core', () => {
    const world = fs.readFileSync(path.join(SRC, 'core/World.js'), 'utf8');
    expect(world).toMatch(/from ['"]\.\/postprocessing\/postProcessingState\.js['"]/);
    expect(world).not.toMatch(/from ['"].*runtime\/postprocessing/);
  });

  it('standalone player closure avoids editor, ui, tutorials and React', () => {
    const playerFiles = listJsFiles(path.join(SRC, 'player'));
    expect(playerFiles.length).toBeGreaterThan(0);
    const { seen } = walkTransitive(playerFiles);
    const violations = [];
    for (const file of seen) {
      const r = rel(file);
      if (/^(editor|ui|tutorials)\//.test(r)) violations.push(`player reaches ${r}`);
      if (r === 'io/assetFileApi.js') violations.push('player reaches the editor asset API client');
      const text = fs.readFileSync(file, 'utf8');
      if (/from ['"]react(-dom)?(\/[^'"]*)?['"]/.test(text)) violations.push(`${r} imports React`);
    }
    expect(violations).toEqual([]);
  });

  // src/dev is the dev-server side (CLI runners, sessions, acceptance harnesses) and may use Node.
  // Browser code must never import it; shared provider data lives in src/providers instead.
  const NODE_BUILTIN = /(?:from|import)\s*\(?\s*['"](?:node:[^'"]+|child_process|fs|fs\/promises|path|os|http|https|net|crypto)['"]/;
  const isDevOrTest = (r) => r.startsWith('dev/') || r.startsWith('tests/');

  it('browser-side code never imports src/dev', () => {
    const entries = listJsFiles(SRC).filter((f) => !isDevOrTest(rel(f)));
    const violations = [];
    for (const file of entries) {
      for (const dep of collectImports(file)) {
        if (rel(dep).startsWith('dev/')) violations.push(`${rel(file)} → ${rel(dep)}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('nothing reachable from browser-side code imports a Node built-in', () => {
    const entries = listJsFiles(SRC).filter((f) => !isDevOrTest(rel(f)));
    const { seen } = walkTransitive(entries);
    const violations = [...seen]
      .filter((file) => NODE_BUILTIN.test(fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')))
      .map((file) => rel(file));
    expect(violations).toEqual([]);
  });

  it('src/providers stays plain data: no Node, React, Three.js or dev imports', () => {
    const entries = listJsFiles(path.join(SRC, 'providers'));
    expect(entries.length).toBeGreaterThan(0);
    const { seen } = walkTransitive(entries);
    const violations = [];
    for (const file of seen) {
      const r = rel(file);
      if (r.startsWith('dev/')) violations.push(`providers reaches ${r}`);
      const text = fs.readFileSync(file, 'utf8');
      if (NODE_BUILTIN.test(text)) violations.push(`${r} imports a Node built-in`);
      const bad = extractBareImportSpecs(text).filter((s) => /^(three|react|react-dom|@dimforge)(\/|$)/.test(s));
      if (bad.length) violations.push(`${r} imports ${bad.join(', ')}`);
    }
    expect(violations).toEqual([]);
  });

  it('SceneView does not import editor modules', () => {
    const sceneViewDir = path.join(SRC, 'runtime/sceneView');
    const sceneView = [path.join(SRC, 'runtime/SceneView.js'), ...fs.readdirSync(sceneViewDir).map((f) => path.join(sceneViewDir, f))]
      .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(sceneView).not.toMatch(/from ['"][^'"]*editor\//);
  });

  it('production src has no relative-import cycles (excl. tests)', () => {
    // Covers the whole browser + Node production graph under src/ without a new dependency.
    // Alias/path-mapped imports are not used in this repo; relative ESM (+ rare require) is the edge set.
    const prodFiles = listJsFiles(SRC).filter((f) => {
      const r = rel(f);
      return !r.startsWith('tests/') && !r.includes('/__');
    });
    expect(prodFiles.length).toBeGreaterThan(100);
    const cycles = findRelativeImportCycles(prodFiles);
    expect(cycles).toEqual([]);
  });
});
