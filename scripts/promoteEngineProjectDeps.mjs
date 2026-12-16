#!/usr/bin/env node
/**
 * Promote Project Content assets that Engine Content depends on into Engine Content.
 * Keeps the same asset ids (no silent reference rewrite). Project levels may keep
 * using those ids — Project → Engine is allowed.
 *
 * Usage:
 *   node scripts/promoteEngineProjectDeps.mjs --dry-run
 *   node scripts/promoteEngineProjectDeps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAssetReferences } from '../vite-plugins/assetReferenceScan.js';
import { createDependencyIndex } from '../src/assets/assetDependencies.js';
import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
} from '../src/assets/projectEngineContent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY = path.join(ASSETS, 'registry.json');
const dryRun = process.argv.includes('--dry-run');

/** Placeholder face-material ids used by geometry acceptance fixtures (render as default). */
const DANGLING_STUB_MATERIALS = [
  { id: 'mat_wall_face', name: 'Fixture Wall Face', color: '#8a7a6a' },
  { id: 'mat_cap', name: 'Fixture Cap', color: '#7a8a6a' },
  { id: 'mat_side', name: 'Fixture Side', color: '#6a7a8a' },
  { id: 'mat_roof', name: 'Fixture Roof', color: '#8a6a6a' },
  { id: 'mat_buttress', name: 'Fixture Buttress', color: '#6a6a8a' },
  { id: 'mat_keep', name: 'Fixture Keep', color: '#7a6a8a' },
  { id: 'mat_top', name: 'Fixture Top', color: '#6a8a7a' },
  { id: 'mat_floor', name: 'Fixture Floor', color: '#8a8a6a' },
  { id: 'mat_rot', name: 'Fixture Rot', color: '#8a6a7a' },
  { id: 'mat_slope', name: 'Fixture Slope', color: '#6a8a8a' },
];

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/');
}

function enginePathFor(asset) {
  const folder = toPosix(asset.folder);
  const assetPath = toPosix(asset.path);
  const remap = (p) => {
    if (!p) return p;
    if (p === PROJECT_CONTENT_ROOT || p.startsWith(`${PROJECT_CONTENT_ROOT}/`)) {
      return `${ENGINE_CONTENT_ROOT}${p.slice(PROJECT_CONTENT_ROOT.length)}`;
    }
    // Legacy unscoped roots → Engine Content/<same>
    if (!p.startsWith(`${ENGINE_CONTENT_ROOT}/`) && p !== ENGINE_CONTENT_ROOT) {
      return `${ENGINE_CONTENT_ROOT}/${p}`;
    }
    return p;
  };
  return {
    folder: remap(folder) || `${ENGINE_CONTENT_ROOT}/${String(asset.kind || 'Misc')}`,
    path: remap(assetPath),
  };
}

function moveFile(fromAbs, toAbs) {
  if (fromAbs === toAbs) return { skipped: true };
  if (!fs.existsSync(fromAbs)) return { missing: true };
  fs.mkdirSync(path.dirname(toAbs), { recursive: true });
  if (fs.existsSync(toAbs)) {
    if (path.resolve(fromAbs) === path.resolve(toAbs)) return { skipped: true };
    fs.unlinkSync(fromAbs);
    return { cleaned: true };
  }
  fs.renameSync(fromAbs, toAbs);
  return { moved: true };
}

function stubMaterialJson({ id, name, color }) {
  return {
    schemaVersion: 1,
    id,
    name,
    type: 'material',
    shadingModel: 'standard',
    baseColor: color,
    baseColorMapId: null,
    normalMapId: null,
    normalScale: 1,
    roughness: 0.8,
    metalness: 0,
    roughnessMapId: null,
    metalnessMapId: null,
    reflective: false,
    envMapIntensity: 1,
    aoMapId: null,
    aoMapIntensity: 1,
    emissive: '#000000',
    emissiveIntensity: 0,
    emissiveMapId: null,
    opacity: 1,
    transparent: false,
    side: 'front',
    depthWrite: true,
    wireframe: false,
    flatShading: false,
    fog: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

async function collectPromoteIds(registry) {
  const graph = await scanAssetReferences({
    registry,
    assetsDir: ASSETS,
    charactersDir: path.join(ROOT, 'public', 'characters'),
    animationsDir: path.join(ROOT, 'public', 'animations'),
  });
  const index = createDependencyIndex(graph);
  const promote = new Set(index.scopeViolations().map((v) => v.to));
  const queue = [...promote];
  while (queue.length) {
    const id = queue.pop();
    for (const dep of index.dependenciesOf(id)) {
      const node = index.node(dep.id);
      if (node?.scope === 'project' && !promote.has(dep.id)) {
        promote.add(dep.id);
        queue.push(dep.id);
      }
    }
  }
  return { promote, index, graph };
}

function main() {
  const registry = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
  const byId = new Map((registry.assets || []).map((a) => [a.id, a]));

  return collectPromoteIds(registry).then(({ promote }) => {
    const report = { promoted: [], stubs: [], missing: [] };

    for (const id of [...promote].sort()) {
      const asset = byId.get(id);
      if (!asset) {
        report.missing.push(id);
        continue;
      }
      const next = enginePathFor(asset);
      if (next.folder === asset.folder && next.path === asset.path) continue;
      const fromAbs = path.join(ASSETS, asset.path);
      const toAbs = path.join(ASSETS, next.path);
      console.log(`${dryRun ? '[dry] ' : ''}promote ${id}: ${asset.path} → ${next.path}`);
      if (!dryRun) {
        const result = moveFile(fromAbs, toAbs);
        if (result.missing) report.missing.push(id);
        asset.folder = next.folder;
        asset.path = next.path;
        asset.updatedAt = Date.now();
      }
      report.promoted.push({ id, from: asset.path, to: next.path });
    }

    for (const stub of DANGLING_STUB_MATERIALS) {
      if (byId.has(stub.id)) continue;
      const folder = `${ENGINE_CONTENT_ROOT}/Materials/Test Fixtures`;
      const rel = `${folder}/${stub.id}.json`;
      const abs = path.join(ASSETS, rel);
      console.log(`${dryRun ? '[dry] ' : ''}stub material ${stub.id} → ${rel}`);
      if (!dryRun) {
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, `${JSON.stringify(stubMaterialJson(stub), null, 2)}\n`, 'utf8');
        const entry = {
          id: stub.id,
          kind: 'material',
          name: stub.name,
          folder,
          path: rel,
          originalName: `${stub.id}.json`,
          tags: ['fixture', 'geometry-acceptance'],
          meta: { fixtureStub: true },
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        registry.assets.push(entry);
        byId.set(stub.id, entry);
      }
      report.stubs.push(stub.id);
    }

    if (!dryRun) {
      registry.updatedAt = Date.now();
      fs.writeFileSync(REGISTRY, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
    }

    console.log(JSON.stringify({
      dryRun,
      promoted: report.promoted.length,
      stubs: report.stubs.length,
      missing: report.missing,
    }, null, 2));
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
