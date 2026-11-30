import * as THREE from 'three';

/**
 * Preview-only procedural clips for Characters. Not Animation-workspace assets —
 * generated from the live skeleton so a rigged mesh can be motion-checked without
 * waiting for authored clips.
 */

export const PREVIEW_TEST_CLIP_META = [
  { name: 'Test/Idle', duration: 2, source: 'procedural' },
  { name: 'Test/Wave', duration: 2.4, source: 'procedural' },
  { name: 'Test/Look', duration: 2.5, source: 'procedural' },
  { name: 'Test/Run', duration: 0.7, source: 'procedural' },
];

function findBone(root, candidates) {
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.isBone) return;
    const n = obj.name || '';
    if (candidates.some((c) => n === c || n.endsWith(c) || n.endsWith(`:${c}`))) {
      found = obj;
    }
  });
  return found;
}

function quatValues(quats) {
  const out = [];
  for (const q of quats) out.push(q.x, q.y, q.z, q.w);
  return out;
}

function offsetQuat(base, euler) {
  return base.clone().multiply(new THREE.Quaternion().setFromEuler(euler));
}

/**
 * Cycle of 5 samples over `duration` (start = end for seamless LoopRepeat).
 * @param {THREE.Quaternion} q0
 * @param {THREE.Euler[]} offsets
 * @param {number} duration
 */
function cycleTrack(boneName, q0, offsets, duration) {
  const n = offsets.length;
  const times = [];
  const quats = [];
  for (let i = 0; i < n; i += 1) {
    times.push((duration * i) / (n - 1));
    quats.push(offsetQuat(q0, offsets[i]));
  }
  return new THREE.QuaternionKeyframeTrack(
    `${boneName}.quaternion`,
    times,
    quatValues(quats),
  );
}

/**
 * Build procedural AnimationClips for bones present on `root`.
 * Missing bones skip that clip (returns fewer clips).
 * @param {THREE.Object3D} root
 * @returns {THREE.AnimationClip[]}
 */
export function createPreviewTestClips(root) {
  if (!root) return [];
  const clips = [];

  const hips = findBone(root, ['Hips', 'hips', 'Pelvis']);
  const spine = findBone(root, ['Spine01', 'Spine1', 'Spine', 'spine']);
  const head = findBone(root, ['Head', 'head']);
  const rightArm = findBone(root, ['RightArm', 'RightUpperArm', 'rightArm']);
  const rightFore = findBone(root, ['RightForeArm', 'RightLowerArm', 'RightForearm']);
  const leftArm = findBone(root, ['LeftArm', 'LeftUpperArm', 'leftArm']);
  const leftFore = findBone(root, ['LeftForeArm', 'LeftLowerArm', 'LeftForearm']);
  const leftUp = findBone(root, ['LeftUpLeg', 'LeftUpperLeg', 'LeftThigh']);
  const rightUp = findBone(root, ['RightUpLeg', 'RightUpperLeg', 'RightThigh']);
  const leftLeg = findBone(root, ['LeftLeg', 'LeftLowerLeg', 'LeftCalf']);
  const rightLeg = findBone(root, ['RightLeg', 'RightLowerLeg', 'RightCalf']);
  const leftFoot = findBone(root, ['LeftFoot', 'LeftAnkle']);
  const rightFoot = findBone(root, ['RightFoot', 'RightAnkle']);
  const leftShoulder = findBone(root, ['LeftShoulder', 'LeftCollar']);
  const rightShoulder = findBone(root, ['RightShoulder', 'RightCollar']);

  if (hips || spine) {
    const times = [0, 0.5, 1, 1.5, 2];
    const tracks = [];
    if (hips) {
      const q0 = hips.quaternion.clone();
      const yawL = offsetQuat(q0, new THREE.Euler(0, 0.08, 0));
      const yawR = offsetQuat(q0, new THREE.Euler(0, -0.08, 0));
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${hips.name}.quaternion`,
        times,
        quatValues([q0, yawL, q0, yawR, q0]),
      ));
    }
    if (spine) {
      const q0 = spine.quaternion.clone();
      const up = offsetQuat(q0, new THREE.Euler(0.06, 0, 0));
      const down = offsetQuat(q0, new THREE.Euler(-0.04, 0, 0));
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${spine.name}.quaternion`,
        times,
        quatValues([q0, up, q0, down, q0]),
      ));
    }
    if (tracks.length) {
      clips.push(new THREE.AnimationClip('Test/Idle', 2, tracks));
    }
  }

  if (rightArm) {
    const times = [0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4];
    const q0 = rightArm.quaternion.clone();
    // Lift arm (local Z) then flap forearm if present.
    const lift = offsetQuat(q0, new THREE.Euler(0, 0, -1.35));
    const lift2 = offsetQuat(q0, new THREE.Euler(0.15, 0.1, -1.25));
    const tracks = [
      new THREE.QuaternionKeyframeTrack(
        `${rightArm.name}.quaternion`,
        times,
        quatValues([q0, lift, lift, lift2, lift, lift, q0]),
      ),
    ];
    if (rightFore) {
      const f0 = rightFore.quaternion.clone();
      const bend = offsetQuat(f0, new THREE.Euler(0, 0, -0.55));
      const bend2 = offsetQuat(f0, new THREE.Euler(0, 0, -0.2));
      tracks.push(new THREE.QuaternionKeyframeTrack(
        `${rightFore.name}.quaternion`,
        times,
        quatValues([f0, bend, bend2, bend, bend2, bend, f0]),
      ));
    }
    clips.push(new THREE.AnimationClip('Test/Wave', 2.4, tracks));
  }

  if (head) {
    const times = [0, 0.6, 1.25, 1.9, 2.5];
    const q0 = head.quaternion.clone();
    const left = offsetQuat(q0, new THREE.Euler(0, 0.55, 0));
    const right = offsetQuat(q0, new THREE.Euler(0, -0.55, 0));
    const up = offsetQuat(q0, new THREE.Euler(-0.25, 0, 0));
    clips.push(new THREE.AnimationClip('Test/Look', 2.5, [
      new THREE.QuaternionKeyframeTrack(
        `${head.name}.quaternion`,
        times,
        quatValues([q0, left, right, up, q0]),
      ),
    ]));
  }

  // In-place run: 8-phase gait (contact → mid → toe-off → swing), arms opposite legs.
  // Meshy/Mixamo legs swing on local X; arms use X + slight Z (same family as Test/Wave).
  if (leftUp && rightUp) {
    const duration = 0.7;
    const tracks = [];
    // Thigh: +X = forward (Meshy bind). Values are offsets from bind pose.
    const L_THIGH = [0.95, 0.45, -0.15, -0.85, -0.55, 0.05, 0.55, 0.95, 0.95];
    const R_THIGH = [-0.55, 0.05, 0.55, 0.95, 0.95, 0.45, -0.15, -0.85, -0.55];
    // Knee: high bend only in swing; nearly straight at contact.
    const L_KNEE = [0.25, 0.35, 0.7, 1.35, 1.15, 0.55, 0.3, 0.25, 0.25];
    const R_KNEE = [1.15, 0.55, 0.3, 0.25, 0.25, 0.35, 0.7, 1.35, 1.15];
    // Foot: point during swing, dorsiflex toward contact.
    const L_FOOT = [0.15, 0.05, -0.2, -0.45, -0.35, -0.05, 0.1, 0.15, 0.15];
    const R_FOOT = [-0.35, -0.05, 0.1, 0.15, 0.15, 0.05, -0.2, -0.45, -0.35];
    // Arms opposite thighs (left arm back when left leg forward).
    const L_ARM = [-0.75, -0.35, 0.15, 0.7, 0.55, 0.05, -0.4, -0.75, -0.75];
    const R_ARM = [0.55, 0.05, -0.4, -0.75, -0.75, -0.35, 0.15, 0.7, 0.55];
    const L_FORE = [0.85, 0.95, 1.05, 1.15, 1.05, 0.95, 0.85, 0.85, 0.85];
    const R_FORE = [1.05, 0.95, 0.85, 0.85, 0.85, 0.95, 1.05, 1.15, 1.05];
    const HIP_YAW = [0.1, 0.07, 0.02, -0.06, -0.1, -0.07, -0.02, 0.06, 0.1];
    const HIP_PITCH = [0.12, 0.14, 0.1, 0.08, 0.12, 0.14, 0.1, 0.08, 0.12];
    const SPINE_TWIST = [-0.08, -0.05, 0.02, 0.07, 0.08, 0.05, -0.02, -0.07, -0.08];

    const eulersX = (samples, xScale = 1, z = 0) => samples.map(
      (x) => new THREE.Euler(x * xScale, 0, z),
    );
    const eulersYawPitch = (yawSamples, pitchSamples) => yawSamples.map(
      (y, i) => new THREE.Euler(pitchSamples[i], y, 0),
    );

    tracks.push(cycleTrack(leftUp.name, leftUp.quaternion.clone(), eulersX(L_THIGH), duration));
    tracks.push(cycleTrack(rightUp.name, rightUp.quaternion.clone(), eulersX(R_THIGH), duration));

    if (leftLeg) {
      tracks.push(cycleTrack(leftLeg.name, leftLeg.quaternion.clone(), eulersX(L_KNEE), duration));
    }
    if (rightLeg) {
      tracks.push(cycleTrack(rightLeg.name, rightLeg.quaternion.clone(), eulersX(R_KNEE), duration));
    }
    if (leftFoot) {
      tracks.push(cycleTrack(leftFoot.name, leftFoot.quaternion.clone(), eulersX(L_FOOT), duration));
    }
    if (rightFoot) {
      tracks.push(cycleTrack(rightFoot.name, rightFoot.quaternion.clone(), eulersX(R_FOOT), duration));
    }

    if (leftArm) {
      // Slight +Z keeps elbows out of the torso (A-pose → run).
      tracks.push(cycleTrack(
        leftArm.name,
        leftArm.quaternion.clone(),
        L_ARM.map((x) => new THREE.Euler(x, 0, 0.35)),
        duration,
      ));
    }
    if (rightArm) {
      tracks.push(cycleTrack(
        rightArm.name,
        rightArm.quaternion.clone(),
        R_ARM.map((x) => new THREE.Euler(x, 0, -0.35)),
        duration,
      ));
    }
    if (leftFore) {
      tracks.push(cycleTrack(leftFore.name, leftFore.quaternion.clone(), eulersX(L_FORE), duration));
    }
    if (rightFore) {
      tracks.push(cycleTrack(rightFore.name, rightFore.quaternion.clone(), eulersX(R_FORE), duration));
    }
    if (leftShoulder) {
      tracks.push(cycleTrack(
        leftShoulder.name,
        leftShoulder.quaternion.clone(),
        L_ARM.map((x) => new THREE.Euler(x * 0.15, 0, 0.08)),
        duration,
      ));
    }
    if (rightShoulder) {
      tracks.push(cycleTrack(
        rightShoulder.name,
        rightShoulder.quaternion.clone(),
        R_ARM.map((x) => new THREE.Euler(x * 0.15, 0, -0.08)),
        duration,
      ));
    }
    if (spine) {
      tracks.push(cycleTrack(
        spine.name,
        spine.quaternion.clone(),
        SPINE_TWIST.map((y) => new THREE.Euler(0.18, y, 0)),
        duration,
      ));
    }
    if (hips) {
      tracks.push(cycleTrack(
        hips.name,
        hips.quaternion.clone(),
        eulersYawPitch(HIP_YAW, HIP_PITCH),
        duration,
      ));
    }
    if (head) {
      tracks.push(cycleTrack(
        head.name,
        head.quaternion.clone(),
        SPINE_TWIST.map((y) => new THREE.Euler(-0.08, -y * 0.5, 0)),
        duration,
      ));
    }

    clips.push(new THREE.AnimationClip('Test/Run', duration, tracks));
  }

  return clips;
}

/**
 * @param {{ name: string, duration?: number|null, source?: string }[]} glbClips
 */
export function mergePreviewClipLists(glbClips = []) {
  const glb = (glbClips || []).map((c) => ({
    name: c.name,
    duration: c.duration ?? null,
    source: c.source || 'glb',
  }));
  const names = new Set(glb.map((c) => c.name));
  const tests = PREVIEW_TEST_CLIP_META.filter((c) => !names.has(c.name));
  return [...glb, ...tests];
}
