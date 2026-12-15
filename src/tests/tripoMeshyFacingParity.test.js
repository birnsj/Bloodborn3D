/**
 * Meshy is the coordinate reference for character imports.
 * Known-good Tripo GLBs must share the same AABB conventions after bake.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  computeGlbAabbMeters,
  parseGlbChunks,
} from '../dev/mesh/glbPivot.js';
import {
  bakeTripoCharacterGlb,
  tripoCharacterNeedsMeshyFacingYaw,
} from '../dev/mesh/tripoCharacterNormalize.js';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
} from '../providers/tripo/tripoModels.js';
import { buildTestTriangleGlb } from '../dev/mesh/glbPivot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function asset(...parts) {
  return path.join(ROOT, 'public', 'assets', ...parts);
}

function reachableImportWrappers(buf) {
  const { json } = parseGlbChunks(buf);
  const scene = json.scenes[json.scene ?? 0];
  const seen = new Set();
  const stack = [...(scene?.nodes || [])];
  let n = 0;
  while (stack.length) {
    const i = stack.pop();
    if (seen.has(i)) continue;
    seen.add(i);
    const node = json.nodes[i];
    if (!node) continue;
    if (node.name === 'bbImportScale') n += 1;
    for (const c of node.children || []) stack.push(c);
  }
  return n;
}

describe('Tripo ↔ Meshy character facing parity', () => {
  const meshyPath = asset('Project Content', 'Characters', 'Models', 'mesh_c34066cb0284.glb');
  const tripoSeedPath = asset('Project Content', 'Meshes', 'AI Assets', 'Tripo Model', 'mesh_ea991b1482f2.glb');
  const tripoRigPath = asset('Project Content', 'Meshes', 'AI Assets', 'Tripo-Rig', 'mesh_adb37a5ca4b7.glb');

  it('ships Meshy + Tripo reference GLBs for comparison', () => {
    expect(fs.existsSync(meshyPath)).toBe(true);
    expect(fs.existsSync(tripoSeedPath)).toBe(true);
    expect(fs.existsSync(tripoRigPath)).toBe(true);
  });

  it('Meshy and good Tripo characters share wider-X footprint (face ±Z) and ground pivot', () => {
    for (const file of [meshyPath, tripoSeedPath, tripoRigPath]) {
      const buf = fs.readFileSync(file);
      const aabb = computeGlbAabbMeters(buf);
      expect(aabb.min.y).toBeCloseTo(0, 3);
      expect(aabb.center.x).toBeCloseTo(0, 2);
      expect(aabb.center.z).toBeCloseTo(0, 2);
      // A-pose / T-pose arm span is the wider horizontal axis when facing ±Z.
      expect(aabb.size.x).toBeGreaterThan(aabb.size.z);
    }
  });

  it('re-baking a current Tripo character is a no-op (idempotent)', () => {
    const raw = fs.readFileSync(tripoRigPath);
    const before = computeGlbAabbMeters(raw);
    const wrappersBefore = reachableImportWrappers(raw);
    const once = bakeTripoCharacterGlb(raw, {
      targetHeightMeters: before.size.y,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    });
    expect(once.changed).toBe(false);
    const twice = bakeTripoCharacterGlb(once.buffer, {
      targetHeightMeters: before.size.y,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    });
    expect(twice.changed).toBe(false);
    expect(reachableImportWrappers(twice.buffer)).toBe(wrappersBefore);
    const after = computeGlbAabbMeters(twice.buffer);
    expect(after.size.y).toBeCloseTo(before.size.y, 4);
    expect(after.size.x).toBeCloseTo(before.size.x, 4);
    expect(after.size.z).toBeCloseTo(before.size.z, 4);
  });

  it('does not turn an already-Meshy-facing mesh 180° when sidecar version is stale', () => {
    const raw = fs.readFileSync(asset('fixtures', '3d-api-seeds', 'tripo-studio-goblin.glb'));
    const before = computeGlbAabbMeters(raw);
    expect(before.size.x).toBeGreaterThan(before.size.z * 1.25);
    const baked = bakeTripoCharacterGlb(raw, {
      targetHeightMeters: before.size.y,
      meshyFacingYaw: false,
      meshyFacingYawVersion: 0,
    });
    // Residual −90° must be skipped; otherwise self-heal adds another −90° (= 180°).
    expect(Math.abs(baked.yawRadians || 0)).toBeLessThan(1e-6);
    const after = computeGlbAabbMeters(baked.buffer);
    expect(after.size.x).toBeGreaterThan(after.size.z);
  });

  it('self-heals a false-current sidecar that only got height scale (wider Z)', () => {
    // Unskinned Tripo-style root: deeper than wide (= still facing ±X).
    const raw = buildTestTriangleGlb([
      -0.2, 0, -0.45,
      0.2, 0, -0.45,
      0, 1.0, 0.45,
    ]);
    const before = computeGlbAabbMeters(raw);
    expect(tripoCharacterNeedsMeshyFacingYaw(before.size)).toBe(true);

    const healed = bakeTripoCharacterGlb(raw, {
      targetHeightMeters: before.size.y,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    });
    expect(healed.changed).toBe(true);
    expect(Math.abs(healed.yawRadians)).toBeCloseTo(Math.abs(TRIPO_CHARACTER_YAW_TO_MESHY), 5);
    const after = computeGlbAabbMeters(healed.buffer);
    expect(after.size.x).toBeGreaterThan(after.size.z);
    expect(tripoCharacterNeedsMeshyFacingYaw(after.size)).toBe(false);

    const again = bakeTripoCharacterGlb(healed.buffer, {
      targetHeightMeters: after.size.y,
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    });
    expect(again.changed).toBe(false);
  });
});
