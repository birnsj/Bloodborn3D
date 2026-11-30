import { describe, expect, it } from 'vitest';
import {
  MESHY_HUMAN_HEIGHT_METERS,
  buildTestTriangleGlb,
  computeGlbAabbMeters,
  getBindPoseMeshHeightMeters,
  normalizeMeshyImportGlb,
  parseGlbChunks,
  rebakeGlbPivotToBottomCenter,
  shouldNormalizeMeshyHumanScale,
  wrapSceneRootsWithUniformScale,
} from '../dev/mesh/glbPivot.js';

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
});
