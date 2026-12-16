import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createPreviewRagdoll,
  RAGDOLL_BODY_MASS_KG,
} from '../editor/meshy/previewRagdoll.js';

function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

/** T-posed Mixamo-style humanoid in meters (1.7 m tall, no Armature scale). */
function makePosedHumanoid() {
  const root = new THREE.Group();
  const hips = bone('mixamorigHips', root, 0, 0.95, 0);
  const spine = bone('mixamorigSpine', hips, 0, 0.1, 0);
  const spine1 = bone('mixamorigSpine1', spine, 0, 0.15, 0);
  const spine2 = bone('mixamorigSpine2', spine1, 0, 0.15, 0);
  const neck = bone('mixamorigNeck', spine2, 0, 0.15, 0);
  bone('mixamorigHead', neck, 0, 0.1, 0);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const up = bone(`mixamorig${side}UpLeg`, hips, sx * 0.09, -0.05, 0);
    const leg = bone(`mixamorig${side}Leg`, up, 0, -0.42, 0);
    bone(`mixamorig${side}Foot`, leg, 0, -0.42, 0);
    const sh = bone(`mixamorig${side}Shoulder`, spine2, sx * 0.05, 0.1, 0);
    const arm = bone(`mixamorig${side}Arm`, sh, sx * 0.12, 0, 0);
    const fore = bone(`mixamorig${side}ForeArm`, arm, sx * 0.28, 0, 0);
    bone(`mixamorig${side}Hand`, fore, sx * 0.26, 0, 0);
  }
  root.updateMatrixWorld(true);
  return root;
}

function stepSeconds(sim, seconds) {
  const dt = 1 / 60;
  let peakSpeed = 0;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    sim.step(dt);
    for (const b of Object.values(sim.debugSnapshot())) peakSpeed = Math.max(peakSpeed, b.speed);
  }
  return peakSpeed;
}

describe('previewRagdoll simulation', () => {
  it('gives the ragdoll a human-scale total mass (not grams)', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), { settings: { densityScale: 1 } });
    const total = Object.values(sim.debugSnapshot()).reduce((a, b) => a + b.mass, 0);
    expect(total).toBeCloseTo(RAGDOLL_BODY_MASS_KG, 0);
    sim.dispose();
  });

  it('density scale changes total mass', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), { settings: { densityScale: 2 } });
    const total = Object.values(sim.debugSnapshot()).reduce((a, b) => a + b.mass, 0);
    expect(total).toBeCloseTo(RAGDOLL_BODY_MASS_KG * 2, 0);
    sim.dispose();
  });

  it('default shove collapses in place instead of launching the body', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      settings: { impulseAim: 'forward' },
    });
    const peak = stepSeconds(sim, 4);
    const snap = sim.debugSnapshot();
    // Launch bug measured ~60 m/s and a 3.5 m slide with a 14 g body.
    expect(peak).toBeLessThan(12);
    expect(Math.hypot(snap.hips.pos[0], snap.hips.pos[2])).toBeLessThan(1.2);
    expect(snap.hips.pos[1]).toBeLessThan(0.65);
    sim.dispose();
  });

  it('does not re-launch limbs after the body has landed', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      settings: { impulseAim: 'right' },
    });
    stepSeconds(sim, 2.5);
    const resting = stepSeconds(sim, 1.5);
    expect(resting).toBeLessThan(1);
    sim.dispose();
  });

  it('keeps early-fall limb spin calmer than a puppet flail', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      settings: { impulseAim: 'forward', impulseTarget: 'hips' },
    });
    const earlyPeak = stepSeconds(sim, 0.55);
    expect(earlyPeak).toBeLessThan(5.5);
    sim.dispose();
  });

  it('poses collision helpers on the bodies before the first step', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      settings: { densityScale: 1 },
    });
    expect(sim.helpers).toBeTruthy();
    expect(sim.helpers.visible).toBe(true);
    const hipsPivot = sim.helpers.getObjectByName('bbRagdollColPivot_hips');
    expect(hipsPivot).toBeTruthy();
    // Humanoid hips spawn near standing height — not left at the origin.
    expect(hipsPivot.position.y).toBeGreaterThan(0.4);
    sim.setHelpersVisible(false);
    expect(sim.helpers.visible).toBe(false);
    sim.setHelpersVisible(true);
    expect(sim.helpers.visible).toBe(true);
    sim.dispose();
  });
});
