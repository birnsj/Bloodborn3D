import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPreviewRagdoll } from '../editor/meshy/previewRagdoll.js';
import { seatNpcMeshFeetOnOrigin } from '../runtime/play/npcPlaySystem.js';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIGHTHOUSE_GLB = path.join(
  rootDir,
  'public/assets/Project Content/Meshes/mesh_eaae583301f2.glb',
);

function worldPos(bone) {
  bone.updateWorldMatrix(true, false);
  const e = bone.matrixWorld.elements;
  return [e[12], e[13], e[14]];
}

function kneeInteriorDeg(root, side) {
  const up = root.getObjectByName(`${side}UpLeg`);
  const leg = root.getObjectByName(`${side}Leg`);
  const foot = root.getObjectByName(`${side}Foot`);
  const a = worldPos(up);
  const b = worldPos(leg);
  const c = worldPos(foot);
  const ax = a[0] - b[0];
  const ay = a[1] - b[1];
  const az = a[2] - b[2];
  const bx = c[0] - b[0];
  const by = c[1] - b[1];
  const bz = c[2] - b[2];
  const da = Math.hypot(ax, ay, az);
  const db = Math.hypot(bx, by, bz);
  const dot = (ax * bx + ay * by + az * bz) / (da * db);
  return Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
}

describe('ragdollKneeFlexion', () => {
  it('keeps lighthouse knees from folding shut after a hips hit', async () => {
    const buf = readFileSync(LIGHTHOUSE_GLB);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new Promise((resolve, reject) => {
      new GLTFLoader().parse(ab, '', resolve, reject);
    });
    const root = gltf.scene;
    root.rotation.y = Math.PI;
    seatNpcMeshFeetOnOrigin(root, 1.7);
    root.updateMatrixWorld(true);

    const sim = await createPreviewRagdoll(root, {
      floorY: 0,
      settings: {
        impulseAim: 'forward',
        impulseTarget: 'hips',
        impulseStrength: 0.68,
        impulseUpBias: 0.12,
        includeHands: false,
        jointLimits: true,
      },
    });
    expect(sim).toBeTruthy();
    expect(sim.applyHit({
      impulseAim: 'forward',
      impulseTarget: 'hips',
      impulseStrength: 0.68,
      impulseUpBias: 0.12,
    })).toBe(true);

    const dt = 1 / 60;
    for (let i = 0; i < 240; i += 1) sim.step(dt);

    const left = kneeInteriorDeg(root, 'Left');
    const right = kneeInteriorDeg(root, 'Right');
    const hips = root.getObjectByName('Hips');
    const leftFoot = root.getObjectByName('LeftFoot');
    const rightFoot = root.getObjectByName('RightFoot');
    expect(left).toBeGreaterThan(80);
    expect(right).toBeGreaterThan(80);
    expect(worldPos(hips)[1]).toBeLessThan(0.45);
    expect(worldPos(leftFoot)[1]).toBeLessThan(0.35);
    expect(worldPos(rightFoot)[1]).toBeLessThan(0.35);
    sim.dispose();
  });
});
