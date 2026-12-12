import { describe, expect, it } from 'vitest';
import {
  BB_IMPORT_SCALE_NAME,
  MESHY_HUMAN_HEIGHT_METERS,
  buildTestTriangleGlb,
  collapseBbImportScaleWrappers,
  computeGlbAabbMeters,
  getBindPoseMeshHeightMeters,
  glbDocumentHasSkins,
  normalizeMeshyImportGlb,
  packGlb,
  parseGlbChunks,
  rebakeGlbPivotToBottomCenter,
  rebakeGlbYawY,
  shouldNormalizeMeshyHumanScale,
  wrapSceneRootsWithUniformScale,
} from '../dev/mesh/glbPivot.js';
import {
  MESHY_FACING_YAW_VERSION,
  TRIPO_CHARACTER_YAW_TO_MESHY,
  resolveTripoCharacterYawRadians,
} from '../providers/tripo/tripoModels.js';
import { bakeTripoCharacterGlb } from '../dev/mesh/tripoCharacterNormalize.js';

describe('glbPivot bottom-center rebake', () => {
  it('moves a raised/offset triangle so min.y=0 and xz center=0', () => {
    // Triangle centered around (2, 5, -1) with height span 2 → min.y=4
    const glb = buildTestTriangleGlb([
      1, 4, -1.5,
      3, 4, -1.5,
      2, 6, -0.5,
    ]);
    const before = computeGlbAabbMeters(glb);
    expect(before.min.y).toBeCloseTo(4, 5);
    expect(before.center.x).toBeCloseTo(2, 5);
    expect(before.center.z).toBeCloseTo(-1, 5);

    const result = rebakeGlbPivotToBottomCenter(glb);
    expect(result.changed).toBe(true);
    expect(result.pivot).toBe('bottom-center');
    expect(result.offset.x).toBeCloseTo(-2, 5);
    expect(result.offset.y).toBeCloseTo(-4, 5);
    expect(result.offset.z).toBeCloseTo(1, 5);

    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 5);
    expect(after.center.x).toBeCloseTo(0, 5);
    expect(after.center.z).toBeCloseTo(0, 5);
    expect(after.size.y).toBeCloseTo(before.size.y, 5);
  });

  it('is a no-op when already bottom-centered', () => {
    const glb = buildTestTriangleGlb([
      -1, 0, -1,
      1, 0, -1,
      0, 2, 1,
    ]);
    const result = rebakeGlbPivotToBottomCenter(glb);
    expect(result.changed).toBe(false);
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 5);
    expect(after.center.x).toBeCloseTo(0, 5);
    expect(after.center.z).toBeCloseTo(0, 5);
  });

  it('accounts for node translation when measuring and rebaking', () => {
    const glb = buildTestTriangleGlb(
      [
        -0.5, 0, -0.5,
        0.5, 0, -0.5,
        0, 1, 0.5,
      ],
      { translation: [10, 3, -4] },
    );
    const before = computeGlbAabbMeters(glb);
    expect(before.min.y).toBeCloseTo(3, 5);
    expect(before.center.x).toBeCloseTo(10, 5);

    const result = rebakeGlbPivotToBottomCenter(glb);
    expect(result.changed).toBe(true);
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 5);
    expect(after.center.x).toBeCloseTo(0, 5);
    expect(after.center.z).toBeCloseTo(0, 5);
  });
});

describe('Meshy import human-height normalize', () => {
  it('detects upright undersized character-like AABBs', () => {
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 0.49, y: 0.95, z: 0.3 } })).toBe(true);
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 0.8, y: 1.75, z: 0.4 } })).toBe(false);
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 1.2, y: 0.4, z: 1.2 } })).toBe(false);
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 0.05, y: 0.08, z: 0.05 } })).toBe(false);
    // Meshy rigging cm-scale: skipped unless forced
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 0.017, y: 0.017, z: 0.004 } })).toBe(false);
    expect(shouldNormalizeMeshyHumanScale(
      { size: { x: 0.017, y: 0.017, z: 0.004 } },
      1.7,
      { force: true },
    )).toBe(true);
    // Oversized Tripo characters: force must scale *down* (non-force still skips).
    expect(shouldNormalizeMeshyHumanScale({ size: { x: 3.4, y: 3.4, z: 3.4 } }, 1.75)).toBe(false);
    expect(shouldNormalizeMeshyHumanScale(
      { size: { x: 3.4, y: 3.4, z: 3.4 } },
      1.75,
      { force: true },
    )).toBe(true);
  });

  it('force-scales cm-scale imports to the target height', () => {
    const glb = buildTestTriangleGlb([
      -0.005, 0, -0.002,
      0.005, 0, -0.002,
      0, 0.017, 0.002,
    ]);
    const result = normalizeMeshyImportGlb(glb, {
      targetHeightMeters: 1.7,
      forceHumanScale: true,
    });
    expect(result.scaleApplied).toBeCloseTo(1.7 / 0.017, 3);
    expect(result.targetHeightMeters).toBe(1.7);
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 4);
    expect(after.size.y).toBeCloseTo(1.7, 3);
  });

  it('does not double-scale skinned Meshy rigs whose bind-pose height is already human', () => {
    // Meter-scale triangle under Armature scale 0.01 (AABB looks tiny; bind pose is 1.7 m).
    const glb = buildTestTriangleGlb([
      -0.4, 0, -0.1,
      0.4, 0, -0.1,
      0, 1.7, 0.1,
    ], { scale: [0.01, 0.01, 0.01] });
    expect(computeGlbAabbMeters(glb).size.y).toBeCloseTo(0.017, 3);
    expect(getBindPoseMeshHeightMeters(glb)).toBeCloseTo(1.7, 5);

    const result = normalizeMeshyImportGlb(glb, {
      targetHeightMeters: 1.7,
      forceHumanScale: true,
    });
    expect(result.scaleApplied).toBe(1);
    expect(result.targetHeightMeters).toBeNull();
    expect(result.sourceHeightMeters).toBeCloseTo(1.7, 5);
  });

  it('wraps scene roots with scale so Armature scales stay intact', () => {
    const glb = buildTestTriangleGlb([
      -0.2, 0, -0.1,
      0.2, 0, -0.1,
      0, 1, 0.1,
    ], { scale: [0.01, 0.01, 0.01] });
    const before = computeGlbAabbMeters(glb);
    expect(before.size.y).toBeCloseTo(0.01, 5);

    const wrapped = wrapSceneRootsWithUniformScale(glb, 100);
    const after = computeGlbAabbMeters(wrapped);
    expect(after.size.y).toBeCloseTo(1, 3);

    const { json } = parseGlbChunks(wrapped);
    const rootIdx = json.scenes[0].nodes[0];
    const root = json.nodes[rootIdx];
    expect(root.name).toBe('bbImportScale');
    expect(root.scale[0]).toBeCloseTo(100, 5);
    const child = json.nodes[root.children[0]];
    expect(child.scale[0]).toBeCloseTo(0.01, 5);
  });

  it('treats a skin entry as a rigged mesh and a bare mesh as static', () => {
    const bare = buildTestTriangleGlb([
      -0.1, 0, 0,
      0.1, 0, 0,
      0, 0.2, 0,
    ]);
    expect(glbDocumentHasSkins(bare)).toBe(false);
    const { json, bin } = parseGlbChunks(bare);
    json.skins = [{ joints: [0] }];
    expect(glbDocumentHasSkins(packGlb(json, bin))).toBe(true);
  });

  it('force-scales an oversized Tripo-sized character down to the target height', () => {
    const glb = buildTestTriangleGlb([
      -1.5, 0, -1.5,
      1.5, 0, -1.5,
      0, 3.39, 1.5,
    ]);
    const result = normalizeMeshyImportGlb(glb, {
      targetHeightMeters: 1.75,
      forceHumanScale: true,
    });
    expect(result.scaleApplied).toBeCloseTo(1.75 / 3.39, 3);
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 4);
    expect(after.size.y).toBeCloseTo(1.75, 3);
  });

  it('force-scales down when world AABB is taller than bind-pose height', () => {
    // Meter bind-pose under a 2× root scale → world ~3.4 m while bind reads 1.7 m.
    const glb = buildTestTriangleGlb([
      -0.4, 0, -0.1,
      0.4, 0, -0.1,
      0, 1.7, 0.1,
    ], { scale: [2, 2, 2] });
    expect(computeGlbAabbMeters(glb).size.y).toBeCloseTo(3.4, 3);
    expect(getBindPoseMeshHeightMeters(glb)).toBeCloseTo(1.7, 5);

    const result = normalizeMeshyImportGlb(glb, {
      targetHeightMeters: 1.75,
      forceHumanScale: true,
    });
    expect(result.scaleApplied).toBeCloseTo(1.75 / 3.4, 2);
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.size.y).toBeCloseTo(1.75, 2);
  });

  it('force-scales a short centered character and leaves a prop unscaled', () => {
    const glb = buildTestTriangleGlb([
      -0.08, -0.125, -0.04,
      0.08, -0.125, -0.04,
      0, 0.125, 0.04,
    ]);
    const character = normalizeMeshyImportGlb(glb, { forceHumanScale: true });
    expect(character.scaleApplied).toBeCloseTo(MESHY_HUMAN_HEIGHT_METERS / 0.25, 3);
    const after = computeGlbAabbMeters(character.buffer);
    expect(after.min.y).toBeCloseTo(0, 4);
    expect(after.size.y).toBeCloseTo(MESHY_HUMAN_HEIGHT_METERS, 3);

    const prop = normalizeMeshyImportGlb(glb);
    expect(prop.scaleApplied).toBe(1);
    expect(computeGlbAabbMeters(prop.buffer).min.y).toBeCloseTo(0, 4);
    expect(computeGlbAabbMeters(prop.buffer).size.y).toBeCloseTo(0.25, 3);
  });

  it('pivots and scales an undersized upright mesh to ~1.75 m', () => {
    // ~0.95 m tall, centered like a Meshy character export
    const glb = buildTestTriangleGlb([
      -0.2, -0.475, -0.1,
      0.2, -0.475, -0.1,
      0, 0.475, 0.1,
    ]);
    const result = normalizeMeshyImportGlb(glb);
    expect(result.changed).toBe(true);
    expect(result.scaleApplied).toBeCloseTo(MESHY_HUMAN_HEIGHT_METERS / 0.95, 5);
    expect(result.targetHeightMeters).toBe(MESHY_HUMAN_HEIGHT_METERS);

    const after = computeGlbAabbMeters(result.buffer);
    expect(after.min.y).toBeCloseTo(0, 4);
    expect(after.center.x).toBeCloseTo(0, 4);
    expect(after.center.z).toBeCloseTo(0, 4);
    expect(after.size.y).toBeCloseTo(MESHY_HUMAN_HEIGHT_METERS, 3);
  });

  it('does not scale wide flat props', () => {
    const glb = buildTestTriangleGlb([
      -1, 0, -1,
      1, 0, -1,
      0, 0.3, 1,
    ]);
    const result = normalizeMeshyImportGlb(glb);
    expect(result.scaleApplied).toBe(1);
    expect(result.targetHeightMeters).toBeNull();
    const after = computeGlbAabbMeters(result.buffer);
    expect(after.size.y).toBeCloseTo(0.3, 5);
    expect(after.min.y).toBeCloseTo(0, 5);
  });

  it('rebakes +Y yaw −90° so Tripo +X-forward swaps X/Z span toward Meshy +Z', () => {
    // Narrow in X, long in Z — like a Tripo T-pose facing +X (arms along Z).
    const glb = buildTestTriangleGlb([
      -0.2, 0, -0.9,
      0.2, 0, -0.9,
      0, 1.75, 0.9,
    ]);
    const before = computeGlbAabbMeters(glb);
    expect(before.size.x).toBeLessThan(before.size.z);

    const yawed = rebakeGlbYawY(glb, -Math.PI / 2);
    expect(yawed.changed).toBe(true);
    const after = computeGlbAabbMeters(yawed.buffer);
    expect(after.size.x).toBeCloseTo(before.size.z, 4);
    expect(after.size.z).toBeCloseTo(before.size.x, 4);
    expect(after.size.y).toBeCloseTo(before.size.y, 4);
  });

  it('Tripo facing bake is −90° (face X → Z, Meshy match) and keeps feet on the floor', () => {
    expect(TRIPO_CHARACTER_YAW_TO_MESHY).toBeCloseTo(-Math.PI / 2, 6);
    // Narrow in X, long in Z — Tripo T/A-pose facing ±X.
    const glb = buildTestTriangleGlb([
      -0.2, 0, -0.9,
      0.2, 0, -0.9,
      0, 1.75, 0.9,
    ]);
    const before = computeGlbAabbMeters(glb);
    expect(before.size.x).toBeLessThan(before.size.z);
    const normalized = normalizeMeshyImportGlb(glb, {
      forceHumanScale: true,
      yawRadians: TRIPO_CHARACTER_YAW_TO_MESHY,
    });
    expect(normalized.yawRadians).toBeCloseTo(-Math.PI / 2, 6);
    const nAabb = computeGlbAabbMeters(normalized.buffer);
    expect(nAabb.min.y).toBeCloseTo(0, 4);
    expect(nAabb.size.y).toBeCloseTo(1.75, 3);
    // After −90°, arms span X — Meshy-style face ±Z.
    expect(nAabb.size.x).toBeGreaterThan(nAabb.size.z);
  });

  it('collapses nested pure-scale bbImportScale wrappers without dropping yaw', () => {
    const base = buildTestTriangleGlb([
      -0.2, 0, -0.4,
      0.2, 0, -0.4,
      0, 1.0, 0.4,
    ]);
    const once = wrapSceneRootsWithUniformScale(base, 1.5);
    const twice = wrapSceneRootsWithUniformScale(once, 1.5);
    const { json: beforeJson } = parseGlbChunks(twice);
    const beforeWrappers = (beforeJson.nodes || []).filter((n) => n.name === BB_IMPORT_SCALE_NAME);
    expect(beforeWrappers.length).toBe(2);

    const collapsed = collapseBbImportScaleWrappers(twice);
    expect(collapsed.changed).toBe(true);
    const after = computeGlbAabbMeters(collapsed.buffer);
    const before = computeGlbAabbMeters(twice);
    expect(after.size.y).toBeCloseTo(before.size.y, 5);
    const { json } = parseGlbChunks(collapsed.buffer);
    const root = json.nodes[json.scenes[json.scene ?? 0].nodes[0]];
    expect(root.name).toBe(BB_IMPORT_SCALE_NAME);
    expect(root.scale[0]).toBeCloseTo(2.25, 5);
  });

  it('re-normalize multiplies an existing import wrapper instead of nesting another', () => {
    const glb = buildTestTriangleGlb([
      -0.25, 0, -0.15,
      0.25, 0, -0.15,
      0, 1.0, 0.15,
    ]);
    const first = normalizeMeshyImportGlb(glb, {
      forceHumanScale: true,
      targetHeightMeters: 1.75,
    });
    expect(first.scaleApplied).toBeCloseTo(1.75, 3);
    const { json: j1 } = parseGlbChunks(first.buffer);
    expect((j1.nodes || []).filter((n) => n.name === BB_IMPORT_SCALE_NAME)).toHaveLength(0);

    // Skinned path: wrap then re-normalize.
    const skinnedJson = parseGlbChunks(first.buffer).json;
    skinnedJson.skins = [{ joints: [0], inverseBindMatrices: 0 }];
    // Minimal fake skin list so applyImportUniformScale takes the wrapper path.
    // Use wrap helper directly to simulate a prior Tripo character import.
    const wrapped = wrapSceneRootsWithUniformScale(
      buildTestTriangleGlb([
        -0.25, 0, -0.15,
        0.25, 0, -0.15,
        0, 1.65, 0.15,
      ]),
      1.0,
    );
    // Force a skin table onto the wrapped doc.
    const parsed = parseGlbChunks(wrapped);
    parsed.json.skins = [{ joints: [0] }];
    const skinnedWrapped = packGlb(parsed.json, parsed.bin);

    const pass1 = normalizeMeshyImportGlb(skinnedWrapped, {
      forceHumanScale: true,
      targetHeightMeters: 1.75,
    });
    const pass2 = normalizeMeshyImportGlb(pass1.buffer, {
      forceHumanScale: true,
      targetHeightMeters: 1.75,
    });
    expect(pass2.changed).toBe(false);
    const countWrappers = (buf) => {
      const { json } = parseGlbChunks(buf);
      const scene = json.scenes[json.scene ?? 0];
      const seen = new Set();
      const stack = [...(scene.nodes || [])];
      let n = 0;
      while (stack.length) {
        const i = stack.pop();
        if (seen.has(i)) continue;
        seen.add(i);
        const node = json.nodes[i];
        if (!node) continue;
        if (node.name === BB_IMPORT_SCALE_NAME) n += 1;
        for (const c of node.children || []) stack.push(c);
      }
      return n;
    };
    expect(countWrappers(pass1.buffer)).toBe(1);
    expect(countWrappers(pass2.buffer)).toBe(1);
    expect(computeGlbAabbMeters(pass2.buffer).size.y).toBeCloseTo(1.75, 3);
  });

  it('resolveTripoCharacterYawRadians is residual-only once sidecar is current', () => {
    expect(resolveTripoCharacterYawRadians({})).toBeCloseTo(TRIPO_CHARACTER_YAW_TO_MESHY, 6);
    expect(resolveTripoCharacterYawRadians({
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    })).toBe(0);
    expect(resolveTripoCharacterYawRadians({
      meshyFacingYaw: true,
      meshyFacingYawVersion: 9,
    })).toBeCloseTo(TRIPO_CHARACTER_YAW_TO_MESHY - Math.PI, 6);
  });

  it('bakeTripoCharacterGlb is idempotent when facing version is current', () => {
    const glb = buildTestTriangleGlb([
      -0.2, 0, -0.9,
      0.2, 0, -0.9,
      0, 1.2, 0.9,
    ]);
    const first = bakeTripoCharacterGlb(glb, {});
    expect(first.yawRadians).toBeCloseTo(TRIPO_CHARACTER_YAW_TO_MESHY, 6);
    const aabb1 = computeGlbAabbMeters(first.buffer);
    expect(aabb1.size.x).toBeGreaterThan(aabb1.size.z);
    expect(aabb1.size.y).toBeCloseTo(1.75, 3);

    const second = bakeTripoCharacterGlb(first.buffer, {
      meshyFacingYaw: true,
      meshyFacingYawVersion: MESHY_FACING_YAW_VERSION,
    });
    expect(second.changed).toBe(false);
    expect(second.yawRadians).toBe(0);
    const aabb2 = computeGlbAabbMeters(second.buffer);
    expect(aabb2.size.x).toBeCloseTo(aabb1.size.x, 4);
    expect(aabb2.size.z).toBeCloseTo(aabb1.size.z, 4);
  });
});
