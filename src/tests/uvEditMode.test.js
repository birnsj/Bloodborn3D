import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { composeGeometryUv, normalizeActorUv } from '../geometry/uvMapping.js';
import { computeSurfaceUvFrame } from '../runtime/uvFrame.js';
import {
  arrowPlaneDirection,
  buildEditBasis,
  dragLayer,
  intersectRayWithFrame,
  nudgeLayer,
  nudgeSteps,
  planeCoords,
  rotateLayer,
  scaleLayerByDelta,
  scaleLayerByFactor,
  scrollLayer,
  signedAngleDegrees,
} from '../rules/uvEditOps.js';
import {
  applyUvLayer,
  collectUvEntries,
  nudgeUvSession,
  prepareUvEdit,
  restoreUvSession,
  dragUvSession,
} from '../editor/uvEdit/uvEditSession.js';
import { SetStructuralUvCommand } from '../editor/history/uvEditCommands.js';

/**
 * A 2 m x 2 m face in the XY plane facing +Z. Its UV attribute is what the real pipeline bakes:
 * density UV (metres, one tile per metre) -> actor layer -> face layer.
 */
function buildFaceGroup(actorUv, faceUv, { flipWinding = false } = {}) {
  const corners = [[0, 0], [2, 0], [2, 2], [0, 2]];
  const positions = [];
  const uvs = [];
  for (const [x, y] of corners) {
    positions.push(x, y, 0);
    const [u, v] = composeGeometryUv(x, y, actorUv, faceUv);
    uvs.push(u, v);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(flipWinding ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
  geometry.addGroup(0, 6, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.userData = { actorId: 'a', pickable: true, surfaceIds: ['pz'] };
  const group = new THREE.Group();
  group.add(mesh);
  return group;
}

const frontView = [1, 1, 10];
const backView = [1, 1, -10];

function frameFor(actorUv, faceUv, opts = {}) {
  const group = buildFaceGroup(actorUv, faceUv, opts);
  return computeSurfaceUvFrame(group, {
    actorId: 'a',
    surfaceId: 'pz',
    nearPoint: [0.7, 0.4, 0],
    viewPos: opts.viewPos || frontView,
  });
}

/** World point (metres, z = 0) at plane coordinates (editor units). */
function worldFromPlane(frame, q) {
  return [
    frame.origin[0] + (frame.e1[0] * q[0] + frame.e2[0] * q[1]) / 100,
    frame.origin[1] + (frame.e1[1] * q[0] + frame.e2[1] * q[1]) / 100,
    frame.origin[2] + (frame.e1[2] * q[0] + frame.e2[2] * q[1]) / 100,
  ];
}

const uvAt = (frame, q, A, F) => {
  const p = worldFromPlane(frame, q);
  return composeGeometryUv(p[0], p[1], A, F);
};

const close = (a, b, tol = 1e-5) => {
  expect(a[0]).toBeCloseTo(b[0], 4);
  expect(a[1]).toBeCloseTo(b[1], 4);
  expect(Math.abs(a[0] - b[0])).toBeLessThan(tol * 100);
};

const rot = (v, deg) => {
  const r = (deg * Math.PI) / 180;
  return [v[0] * Math.cos(r) - v[1] * Math.sin(r), v[0] * Math.sin(r) + v[1] * Math.cos(r)];
};

const SAMPLES = [[10, 20], [-50, 35], [80, -60], [0, 0]];

const A0 = normalizeActorUv({ scale: { x: 1.5, y: 1.5 }, offset: { x: 0.2, y: -0.1 }, rotation: 20 });
const F0 = normalizeActorUv({ scale: { x: 2, y: 2 }, offset: { x: -0.3, y: 0.4 }, rotation: 10 });

/**
 * For each target, the picture after the op must equal the OLD picture sampled at the moved point:
 * t_new(q) == t_old(T(q)), where T undoes the op about the pivot.
 */
describe('UV edit math matches the real UV pipeline', () => {
  for (const viewPos of [frontView, backView]) {
    for (const target of ['face', 'object']) {
      const side = viewPos === frontView ? 'seen from the front' : 'seen from behind';
      const setup = () => {
        const frame = frameFor(A0, F0, { viewPos });
        const basis = buildEditBasis({ frame, target, actorUv: A0, faceUv: F0 });
        const pivot = basis.pivot;
        const apply = (layer) => (target === 'face'
          ? { A: A0, F: layer }
          : { A: layer, F: F0 });
        return { frame, basis, pivot, apply };
      };

      it(`scroll moves the picture by the dragged distance (${target}, ${side})`, () => {
        const { frame, basis, apply } = setup();
        const d = [30, -10];
        const { A, F } = apply(scrollLayer(basis, d));
        for (const q of SAMPLES) {
          close(uvAt(frame, q, A, F), uvAt(frame, [q[0] - d[0], q[1] - d[1]], A0, F0));
        }
      });

      it(`rotate turns the picture counter-clockwise about the face centre (${target}, ${side})`, () => {
        const { frame, basis, pivot, apply } = setup();
        const phi = 25;
        const { A, F } = apply(rotateLayer(basis, phi));
        for (const q of SAMPLES) {
          const rel = rot([q[0] - pivot[0], q[1] - pivot[1]], -phi);
          close(
            uvAt(frame, q, A, F),
            uvAt(frame, [pivot[0] + rel[0], pivot[1] + rel[1]], A0, F0),
          );
        }
      });

      it(`scale grows the picture about the face centre (${target}, ${side})`, () => {
        const { frame, basis, pivot, apply } = setup();
        // 2 divides both layer scales exactly (2 and 1.5), so the 4-decimal save rounding adds no error.
        const k = 2;
        const { A, F } = apply(scaleLayerByFactor(basis, k));
        for (const q of SAMPLES) {
          const rel = [(q[0] - pivot[0]) / k, (q[1] - pivot[1]) / k];
          close(
            uvAt(frame, q, A, F),
            uvAt(frame, [pivot[0] + rel[0], pivot[1] + rel[1]], A0, F0),
          );
        }
      });
    }
  }

  it('scroll stays exact for a non-uniform scale', () => {
    const F = normalizeActorUv({ scale: { x: 2, y: 3 }, offset: { x: 0, y: 0 }, rotation: 35 });
    const frame = frameFor(normalizeActorUv(), F);
    const basis = buildEditBasis({ frame, target: 'face', actorUv: normalizeActorUv(), faceUv: F });
    const d = [-40, 25];
    const next = scrollLayer(basis, d);
    for (const q of SAMPLES) {
      close(
        uvAt(frame, q, normalizeActorUv(), next),
        uvAt(frame, [q[0] - d[0], q[1] - d[1]], normalizeActorUv(), F),
      );
    }
  });

  it('a mirrored face (reversed winding) still reads the same frame', () => {
    const front = frameFor(A0, F0);
    const flipped = frameFor(A0, F0, { flipWinding: true });
    expect(flipped.normal[2]).toBeCloseTo(1, 6);
    expect(flipped.J[0][0]).toBeCloseTo(front.J[0][0], 6);
    expect(flipped.J[1][1]).toBeCloseTo(front.J[1][1], 6);
  });
});

describe('face frame from the live mesh', () => {
  it('faces the viewer and reports the centre and the UV at the centre', () => {
    const front = frameFor(A0, F0);
    expect(front.normal[2]).toBeCloseTo(1, 6);
    const back = frameFor(A0, F0, { viewPos: backView });
    expect(back.normal[2]).toBeCloseTo(-1, 6);
    expect(front.center[0]).toBeCloseTo(1, 6);
    expect(front.center[1]).toBeCloseTo(1, 6);
    const expected = composeGeometryUv(1, 1, A0, F0);
    expect(front.tCenter[0]).toBeCloseTo(expected[0], 5);
    expect(front.tCenter[1]).toBeCloseTo(expected[1], 5);
  });

  it('J is the UV change per editor unit (scale 3 x 2 on a 100 unit tile)', () => {
    const frame = frameFor(normalizeActorUv(), { scale: { x: 3, y: 2 }, offset: { x: 0, y: 0 }, rotation: 0 });
    expect(frame.J[0][0]).toBeCloseTo(0.03, 6);
    expect(frame.J[1][1]).toBeCloseTo(0.02, 6);
  });

  it('picks the largest face when no surface is named', () => {
    const group = buildFaceGroup(normalizeActorUv(), normalizeActorUv());
    const frame = computeSurfaceUvFrame(group, { actorId: 'a', viewPos: frontView });
    expect(frame.surfaceId).toBe('pz');
  });

  it('returns null for a surface the actor does not have', () => {
    const group = buildFaceGroup(normalizeActorUv(), normalizeActorUv());
    expect(computeSurfaceUvFrame(group, { actorId: 'a', surfaceId: 'nx', viewPos: frontView })).toBeNull();
  });

  it('maps a ray onto the face plane', () => {
    const frame = frameFor(A0, F0);
    const hit = intersectRayWithFrame(frame, [0.5, 0.5, 5], [0, 0, -1]);
    expect(hit[2]).toBeCloseTo(0, 6);
    const q = planeCoords(frame, hit);
    const back = worldFromPlane(frame, q);
    expect(back[0]).toBeCloseTo(0.5, 6);
    expect(intersectRayWithFrame(frame, [0, 0, 5], [1, 0, 0])).toBeNull();
  });
});

describe('snapping and steps', () => {
  const frame = frameFor(normalizeActorUv(), normalizeActorUv());
  const basis = buildEditBasis({
    frame, target: 'face', actorUv: normalizeActorUv(), faceUv: normalizeActorUv(),
  });

  it('scroll drag snaps each axis to the grid', () => {
    const next = dragLayer(basis, 'move', {
      start: [0, 0], current: [37, -10], snap: true, grid: 25, rotationStep: 5, scaleStep: 0.1,
    });
    expect(next.offset.x).toBeCloseTo(-0.25, 5);
    expect(next.offset.y).toBeCloseTo(0, 5);
    const other = dragLayer(basis, 'move', {
      start: [0, 0], current: [-13, 40], snap: true, grid: 25, rotationStep: 5, scaleStep: 0.1,
    });
    expect(other.offset.x).toBeCloseTo(0.25, 5);
    expect(other.offset.y).toBeCloseTo(-0.5, 5);
  });

  it('scroll drag on a widget axis ignores the other face component', () => {
    const settings = { snap: false, grid: 25, rotationStep: 5, scaleStep: 0.1 };
    const constrained = dragLayer(basis, 'move', {
      start: [0, 0], current: [50, 40], ...settings, axis: 'e1',
    });
    const axisOnly = dragLayer(basis, 'move', {
      start: [0, 0], current: [50, 0], ...settings,
    });
    expect(constrained.offset.x).toBeCloseTo(axisOnly.offset.x, 5);
    expect(constrained.offset.y).toBeCloseTo(axisOnly.offset.y, 5);
  });

  it('scroll drag is free with snap off', () => {
    const next = dragLayer(basis, 'move', {
      start: [0, 0], current: [37, 0], snap: false, grid: 25, rotationStep: 5, scaleStep: 0.1,
    });
    expect(next.offset.x).toBeCloseTo(-0.37, 5);
  });

  it('rotate drag snaps to the rotation step', () => {
    const [px, py] = basis.pivot;
    const next = dragLayer(basis, 'rotate', {
      start: [px + 100, py], current: [px + 100 * Math.cos(0.4), py + 100 * Math.sin(0.4)],
      snap: true, grid: 25, rotationStep: 5, scaleStep: 0.1,
    });
    // 0.4 rad is about 22.9 degrees -> 25; the layer turns the opposite way on a normal-handed face.
    expect(Math.abs(next.rotation)).toBeCloseTo(25, 3);
  });

  it('scale drag steps the scale in whole snap increments', () => {
    const [px, py] = basis.pivot;
    const next = dragLayer(basis, 'scale', {
      start: [px + 100, py], current: [px + 130, py], snap: true, grid: 25, rotationStep: 5, scaleStep: 0.1,
    });
    // 1.3x bigger -> scale 1/1.3 = 0.769 -> change -0.231 -> snapped to -0.2 -> 0.8
    expect(next.scale.x).toBeCloseTo(0.8, 4);
    expect(next.scale.y).toBeCloseTo(0.8, 4);
  });

  it('arrow steps: one step with snap, a tenth with Shift or with snap off', () => {
    const base = { gridSize: 25, rotationStep: 5, scaleStep: 0.1 };
    expect(nudgeSteps({ ...base, snap: true }, false)).toEqual({ scroll: 25, rotate: 5, scale: 0.1 });
    const fine = nudgeSteps({ ...base, snap: true }, true);
    expect(fine.scroll).toBeCloseTo(2.5, 9);
    expect(fine.rotate).toBeCloseTo(0.5, 9);
    expect(fine.scale).toBeCloseTo(0.01, 9);
    const off = nudgeSteps({ ...base, snap: false }, false);
    expect(off.scroll).toBeCloseTo(2.5, 9);
  });

  it('scale steps add to the scale and never reach zero', () => {
    const up = scaleLayerByDelta(basis, 0.1);
    expect(up.scale.x).toBeCloseTo(1.1, 5);
    const tiny = scaleLayerByDelta(basis, -5);
    expect(tiny.scale.x).toBeCloseTo(0.01, 5);
  });

  it('signed angle is counter-clockwise positive', () => {
    expect(signedAngleDegrees([1, 0], [0, 1])).toBeCloseTo(90, 6);
    expect(signedAngleDegrees([1, 0], [0, -1])).toBeCloseTo(-90, 6);
  });
});

describe('arrow keys follow the screen', () => {
  const frame = frameFor(normalizeActorUv(), normalizeActorUv());
  // Camera looking down -Z at the face: screen right = +X, up = +Y.
  const camera = { right: [1, 0, 0], up: [0, 1, 0] };

  it('moves the picture toward the arrow along a face axis', () => {
    const right = arrowPlaneDirection(frame, camera, 'ArrowRight');
    const up = arrowPlaneDirection(frame, camera, 'ArrowUp');
    // World +X is plane e1 here, so Right is +e1 and Up is +e2.
    expect(right).toEqual([1, 0]);
    expect(up).toEqual([0, 1]);
    expect(arrowPlaneDirection(frame, camera, 'ArrowLeft')).toEqual([-1, 0]);
    expect(arrowPlaneDirection(frame, camera, 'ArrowDown')).toEqual([0, -1]);
  });

  it('keeps Right on screen-right when the camera turns the face on its side', () => {
    // Camera rolled 90 degrees: screen right = +Y.
    const rolled = { right: [0, 1, 0], up: [-1, 0, 0] };
    const dir = arrowPlaneDirection(frame, rolled, 'ArrowRight');
    expect(dir).toEqual([0, 1]);
    expect(arrowPlaneDirection(frame, rolled, 'ArrowUp')).toEqual([-1, 0]);
  });

  it('an arrow scroll moves the picture exactly one grid step on the face', () => {
    const basis = buildEditBasis({
      frame, target: 'face', actorUv: normalizeActorUv(), faceUv: normalizeActorUv(),
    });
    const steps = nudgeSteps({ gridSize: 25, snap: true, rotationStep: 5, scaleStep: 0.1 }, false);
    const next = nudgeLayer(basis, frame, camera, 'move', 'ArrowRight', steps);
    // Picture moves +25 units right: UV at a point equals the old UV 25 units to its left.
    expect(next.offset.x).toBeCloseTo(-0.25, 5);
  });

  it('rotate arrows turn clockwise on Right / Up and counter-clockwise on Left / Down', () => {
    const basis = buildEditBasis({
      frame, target: 'face', actorUv: normalizeActorUv(), faceUv: normalizeActorUv(),
    });
    const steps = nudgeSteps({ gridSize: 25, snap: true, rotationStep: 5, scaleStep: 0.1 }, false);
    const cw = nudgeLayer(basis, frame, camera, 'rotate', 'ArrowRight', steps);
    const ccw = nudgeLayer(basis, frame, camera, 'rotate', 'ArrowLeft', steps);
    expect(cw.rotation).toBeCloseTo(-ccw.rotation, 6);
    expect(Math.abs(cw.rotation)).toBeCloseTo(5, 6);
  });
});

/** Minimal world: one actor with a Brush-like structural component and the face group above. */
function makeScene({ actorUv = normalizeActorUv(), faceUVs = null } = {}) {
  const comp = { type: 'Brush', uv: actorUv, faceUVs };
  const actor = { id: 'a', getComponent: (type) => (type === 'Brush' ? comp : null) };
  const world = { getActor: (id) => (id === 'a' ? actor : null) };
  let faceUv = faceUVs?.pz || normalizeActorUv();
  const sceneView = {
    refreshes: 0,
    getUvEditFrame: (actorId, surfaceId, nearPoint, viewPos) => computeSurfaceUvFrame(
      buildFaceGroup(comp.uv, comp.faceUVs?.pz || faceUv),
      { actorId, surfaceId, nearPoint, viewPos },
    ),
    refreshUvActors() { sceneView.refreshes += 1; },
  };
  const camera = {
    updateMatrixWorld() {},
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 10, 1] },
  };
  return { comp, world, sceneView, camera };
}

describe('UV edit session', () => {
  const settings = { gridSize: 25, gridSnap: true, rotationSnapDegrees: 5, scaleSnapIncrement: 0.1 };

  it('face target writes faceUVs and leaves the actor UV alone', () => {
    const { comp, world, sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'face', actorIds: ['a'], primaryId: 'a', surfaceId: 'pz',
      nearPoint: [0.5, 0.5, 0], camera,
    });
    expect(prepared.ok).toBe(true);
    nudgeUvSession(prepared.session, world, sceneView, {
      key: 'ArrowRight', mode: 'move', settings,
    });
    expect(comp.faceUVs.pz.offset.x).toBeCloseTo(-0.25, 5);
    expect(comp.uv.offset.x).toBe(0);
    expect(sceneView.refreshes).toBe(1);
  });

  it('object target writes the actor UV and leaves faceUVs alone', () => {
    const { comp, world, sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'object', actorIds: ['a'], primaryId: 'a', surfaceId: 'pz', camera,
    });
    nudgeUvSession(prepared.session, world, sceneView, {
      key: 'ArrowUp', mode: 'move', settings,
    });
    expect(comp.uv.offset.y).toBeCloseTo(-0.25, 5);
    expect(comp.faceUVs).toBeFalsy();
  });

  it('Shift is a tenth of the step; Snap off is always a tenth', () => {
    const run = (extra, fine) => {
      const { comp, world, sceneView, camera } = makeScene();
      const prepared = prepareUvEdit({
        world, sceneView, target: 'face', actorIds: ['a'], primaryId: 'a', surfaceId: 'pz', camera,
      });
      nudgeUvSession(prepared.session, world, sceneView, {
        key: 'ArrowRight', mode: 'move', settings: { ...settings, ...extra }, fine,
      });
      return comp.faceUVs.pz.offset.x;
    };
    expect(run({}, true)).toBeCloseTo(-0.025, 5);
    expect(run({ gridSnap: false }, false)).toBeCloseTo(-0.025, 5);
  });

  it('a face target needs a picked face', () => {
    const { world, sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'face', actorIds: ['a'], primaryId: 'a', surfaceId: null, camera,
    });
    expect(prepared.ok).toBe(false);
    expect(prepared.reason).toMatch(/click a face/i);
  });

  it('rejects actors without a structural component', () => {
    const world = { getActor: () => ({ getComponent: () => null }) };
    const prepared = prepareUvEdit({
      world, sceneView: {}, target: 'object', actorIds: ['x'], camera: {},
    });
    expect(prepared.ok).toBe(false);
  });

  it('a drag is live and restores exactly on cancel', () => {
    const { comp, world, sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'face', actorIds: ['a'], primaryId: 'a', surfaceId: 'pz',
      nearPoint: [0.5, 0.5, 0], camera,
    });
    const { session } = prepared;
    const ok = dragUvSession(session, world, sceneView, {
      ray: { origin: [0.75, 0.5, 5], dir: [0, 0, -1] }, mode: 'move', settings,
    });
    expect(ok).toBe(true);
    // Pointer moved +25 units along the face; grid snap keeps it on the step.
    expect(comp.faceUVs.pz.offset.x).toBeCloseTo(-0.25, 5);
    expect(collectUvEntries(session, world)).toHaveLength(1);
    restoreUvSession(session, world, sceneView);
    expect(comp.faceUVs).toBeFalsy();
    expect(collectUvEntries(session, world)).toHaveLength(0);
  });

  it('Object target moves every selected actor by the same change', () => {
    const compA = { type: 'Brush', uv: normalizeActorUv(), faceUVs: null };
    const compB = { type: 'Brush', uv: normalizeActorUv({ offset: { x: 1, y: 1 } }), faceUVs: null };
    const actors = {
      a: { id: 'a', getComponent: (t) => (t === 'Brush' ? compA : null) },
      b: { id: 'b', getComponent: (t) => (t === 'Brush' ? compB : null) },
    };
    const world = { getActor: (id) => actors[id] };
    const { sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'object', actorIds: ['a', 'b'], primaryId: 'a', surfaceId: 'pz', camera,
    });
    applyUvLayer(prepared.session, world, scrollLayer(prepared.session.basis, [50, 0]));
    expect(compA.uv.offset.x).toBeCloseTo(-0.5, 5);
    expect(compB.uv.offset.x).toBeCloseTo(0.5, 5);
    expect(compB.uv.offset.y).toBeCloseTo(1, 5);
  });
});

describe('SetStructuralUvCommand', () => {
  it('undo restores the snapshot and redo re-applies it', () => {
    const { comp, world, sceneView, camera } = makeScene();
    const prepared = prepareUvEdit({
      world, sceneView, target: 'face', actorIds: ['a'], primaryId: 'a', surfaceId: 'pz', camera,
    });
    nudgeUvSession(prepared.session, world, sceneView, {
      key: 'ArrowRight', mode: 'rotate',
      settings: { gridSize: 25, gridSnap: true, rotationSnapDegrees: 5, scaleSnapIncrement: 0.1 },
    });
    const entries = collectUvEntries(prepared.session, world);
    const after = structuredClone(comp.faceUVs);
    const cmd = new SetStructuralUvCommand({ world, entries, label: 'Face UV rotate' });
    cmd.undo();
    expect(comp.faceUVs).toBeNull();
    cmd.do();
    expect(comp.faceUVs).toEqual(after);
    expect(cmd.label).toBe('Face UV rotate');
  });
});
