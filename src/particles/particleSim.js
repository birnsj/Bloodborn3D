/**
 * CPU particle simulation for Particle System V2 (multi-emitter).
 * Engine-neutral definition in; typed arrays out. No Three.js.
 */
import { normalizeParticleSystemDefinition } from './ParticleSystemDefinition.js';
import {
  evalColorCurve,
  evalNumberCurve,
  flipbookUvRect,
  normalizeParticleEmitterDefinition,
} from './particleEmitterDefinition.js';

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function randRange(rng, a, b) {
  return a + rng() * (b - a);
}

function normalizeDir(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function sampleShape(em, rng) {
  const dirLenSq = (em.direction.x ** 2) + (em.direction.y ** 2) + (em.direction.z ** 2);
  const floatInPlace = dirLenSq <= 1e-8;
  const dir = floatInPlace
    ? [0, 1, 0]
    : normalizeDir(em.direction.x, em.direction.y, em.direction.z);
  const spreadRad = (em.spread * Math.PI) / 180;

  /** Omnidirectional unit vector — used for Float in place. */
  const randomDir = () => {
    const u = rng() * Math.PI * 2;
    const v = Math.acos(2 * rng() - 1);
    return [
      Math.sin(v) * Math.cos(u),
      Math.cos(v),
      Math.sin(v) * Math.sin(u),
    ];
  };

  const coneDir = () => {
    if (floatInPlace) return randomDir();
    const yaw = rng() * Math.PI * 2;
    const pitch = randRange(rng, 0, spreadRad);
    // Build orthonormal basis around direction
    const up = Math.abs(dir[1]) < 0.99 ? [0, 1, 0] : [1, 0, 0];
    const [sx, sy, sz] = normalizeDir(
      up[1] * dir[2] - up[2] * dir[1],
      up[2] * dir[0] - up[0] * dir[2],
      up[0] * dir[1] - up[1] * dir[0],
    );
    const [tx, ty, tz] = normalizeDir(
      dir[1] * sz - dir[2] * sy,
      dir[2] * sx - dir[0] * sz,
      dir[0] * sy - dir[1] * sx,
    );
    const sinP = Math.sin(pitch);
    const cosP = Math.cos(pitch);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    return normalizeDir(
      dir[0] * cosP + (sx * cosY + tx * sinY) * sinP,
      dir[1] * cosP + (sy * cosY + ty * sinY) * sinP,
      dir[2] * cosP + (sz * cosY + tz * sinY) * sinP,
    );
  };

  let px = 0;
  let py = 0;
  let pz = 0;
  let vx; let vy; let vz;

  if (em.shape === 'point') {
    [vx, vy, vz] = coneDir();
  } else if (em.shape === 'sphere') {
    const r = em.shapeEmitFromVolume
      ? em.shapeRadius * Math.cbrt(rng())
      : em.shapeRadius;
    const u = rng() * Math.PI * 2;
    const v = Math.acos(2 * rng() - 1);
    px = r * Math.sin(v) * Math.cos(u);
    py = r * Math.cos(v);
    pz = r * Math.sin(v) * Math.sin(u);
    [vx, vy, vz] = em.shapeEmitFromVolume
      ? normalizeDir(px, py, pz)
      : coneDir();
  } else if (em.shape === 'box') {
    const sx = em.shapeSize.x;
    const sy = em.shapeSize.y;
    const sz = em.shapeSize.z;
    if (em.shapeEmitFromVolume) {
      px = (rng() - 0.5) * sx;
      py = (rng() - 0.5) * sy;
      pz = (rng() - 0.5) * sz;
    } else {
      // Surface: pick a face
      const face = Math.floor(rng() * 6);
      const u = rng() - 0.5;
      const v = rng() - 0.5;
      if (face === 0) { px = sx / 2; py = u * sy; pz = v * sz; }
      else if (face === 1) { px = -sx / 2; py = u * sy; pz = v * sz; }
      else if (face === 2) { py = sy / 2; px = u * sx; pz = v * sz; }
      else if (face === 3) { py = -sy / 2; px = u * sx; pz = v * sz; }
      else if (face === 4) { pz = sz / 2; px = u * sx; py = v * sy; }
      else { pz = -sz / 2; px = u * sx; py = v * sy; }
    }
    [vx, vy, vz] = coneDir();
  } else if (em.shape === 'disc') {
    const r = em.shapeEmitFromVolume
      ? em.shapeRadius * Math.sqrt(rng())
      : em.shapeRadius;
    const ang = rng() * Math.PI * 2;
    // Disc in XZ plane relative to direction up
    px = Math.cos(ang) * r;
    py = 0;
    pz = Math.sin(ang) * r;
    [vx, vy, vz] = coneDir();
  } else {
    // cone (default): emit from origin along cone
    [vx, vy, vz] = coneDir();
  }

  return { px, py, pz, vx, vy, vz };
}

/**
 * @param {object} def ParticleSystemDefinition (V1 or V2)
 * @param {{
 *   particleMax?: number,
 *   emitterMax?: number,
 *   getWorldMatrix?: () => { elements: Float32Array|number[] }|null,
 * }} [opts]
 */
export function createParticleSim(def, opts = {}) {
  let effect = normalizeParticleSystemDefinition(def || {});
  const particleMaxBudget = Number.isFinite(opts.particleMax) ? opts.particleMax : 4096;
  const emitterMaxBudget = Number.isFinite(opts.emitterMax) ? opts.emitterMax : 16;
  const restartOneShots = opts.restartOneShots !== false;

  function activeEmitters() {
    // Preserve original indices so live particles keep a stable emitterIndex.
    return effect.emitters
      .map((e, index) => ({ e, index }))
      .filter(({ e }) => e.enabled)
      .slice(0, emitterMaxBudget);
  }

  function totalMax() {
    const sum = activeEmitters().reduce((s, { e }) => s + e.maxParticles, 0);
    return Math.max(1, Math.min(particleMaxBudget, sum || 1));
  }

  const max = totalMax();
  const positions = new Float32Array(max * 3);
  const colors = new Float32Array(max * 4);
  const sizes = new Float32Array(max);
  const angles = new Float32Array(max);
  const ages = new Float32Array(max);
  const lifetimes = new Float32Array(max);
  const vel = new Float32Array(max * 3);
  const angularVel = new Float32Array(max);
  const alive = new Uint8Array(max);
  const emitterIndex = new Int16Array(max);
  const uvRects = new Float32Array(max * 4); // u0,v0,u1,v1
  const baseSizes = new Float32Array(max);

  let rng = createRng(effect.seed || 1);
  let resets = 0;
  let emitAcc = [];
  let burstNext = [];
  let elapsed = 0;
  let activeCount = 0;

  function kill(i) {
    alive[i] = 0;
    sizes[i] = 0;
    colors[i * 4 + 3] = 0;
    angles[i] = 0;
    positions[i * 3] = 0;
    positions[i * 3 + 1] = -9999;
    positions[i * 3 + 2] = 0;
    emitterIndex[i] = -1;
  }

  function findSlot() {
    for (let i = 0; i < max; i += 1) {
      if (!alive[i]) return i;
    }
    return -1;
  }

  function applyWorld(px, py, pz, vx, vy, vz) {
    const m = typeof opts.getWorldMatrix === 'function' ? opts.getWorldMatrix() : null;
    if (!m?.elements) return { px, py, pz, vx, vy, vz };
    const e = m.elements;
    // position
    const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
    const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
    const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
    // direction (no translation)
    const dx = e[0] * vx + e[4] * vy + e[8] * vz;
    const dy = e[1] * vx + e[5] * vy + e[9] * vz;
    const dz = e[2] * vx + e[6] * vy + e[10] * vz;
    return { px: wx, py: wy, pz: wz, vx: dx, vy: dy, vz: dz };
  }

  function spawn(i, em, emIdx) {
    const life = randRange(rng, em.lifetimeMin, em.lifetimeMax);
    const speed = randRange(rng, em.speedMin, em.speedMax);
    let { px, py, pz, vx, vy, vz } = sampleShape(em, rng);
    vx *= speed;
    vy *= speed;
    vz *= speed;

    if (em.simulationSpace === 'world') {
      ({ px, py, pz, vx, vy, vz } = applyWorld(px, py, pz, vx, vy, vz));
    }

    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    vel[i * 3] = vx;
    vel[i * 3 + 1] = vy;
    vel[i * 3 + 2] = vz;
    ages[i] = 0;
    lifetimes[i] = Math.max(0.05, life);
    alive[i] = 1;
    emitterIndex[i] = emIdx;
    angles[i] = em.startRotation + (rng() * 2 - 1) * em.startRotationRandom;
    angularVel[i] = randRange(rng, em.angularVelocityMin, em.angularVelocityMax);
    const baseSize = randRange(rng, em.sizeMin, em.sizeMax);
    baseSizes[i] = baseSize;
    sizes[i] = baseSize;
  }

  function spawnWrapped(i, em, emIdx) {
    spawn(i, em, emIdx);
  }

  function emit(em, emIdx, count) {
    let spawned = 0;
    for (let n = 0; n < count; n += 1) {
      const i = findSlot();
      if (i < 0) break;
      spawnWrapped(i, em, emIdx);
      spawned += 1;
    }
    return spawned;
  }

  function writeVisual(i) {
    const emIdx = emitterIndex[i];
    const em = effect.emitters[emIdx];
    if (!em || !em.enabled) {
      kill(i);
      return;
    }
    const life = lifetimes[i] || 1;
    const t = Math.min(1, ages[i] / life);
    const [r, g, b] = evalColorCurve(em.colorOverLife, t);
    const opacity = evalNumberCurve(em.opacityOverLife, t);
    const sizeMul = evalNumberCurve(em.sizeOverLife, t);
    colors[i * 4] = r;
    colors[i * 4 + 1] = g;
    colors[i * 4 + 2] = b;
    colors[i * 4 + 3] = opacity;
    sizes[i] = baseSizes[i] * sizeMul;
    angles[i] += 0; // angle integrated in update
    const uv = flipbookUvRect(em.flipbook, ages[i]);
    uvRects[i * 4] = uv.u0;
    uvRects[i * 4 + 1] = uv.v0;
    uvRects[i * 4 + 2] = uv.u1;
    uvRects[i * 4 + 3] = uv.v1;
  }

  function reset() {
    elapsed = 0;
    emitAcc = effect.emitters.map(() => 0);
    burstNext = effect.emitters.map(() => 0);
    activeCount = 0;
    resets += 1;
    rng = createRng((effect.seed || 1) + (opts.varyOnReset ? resets * 7919 : 0));
    for (let i = 0; i < max; i += 1) kill(i);
  }

  function setDefinition(next) {
    effect = normalizeParticleSystemDefinition(next || {});
    const n = effect.emitters.length;
    while (emitAcc.length < n) emitAcc.push(0);
    while (burstNext.length < n) burstNext.push(0);
    emitAcc.length = n;
    burstNext.length = n;
    rng = createRng(effect.seed || 1);
  }

  function withinEmitWindow(em) {
    if (!(em.emitEnd > em.emitStart)) return true;
    return elapsed >= em.emitStart && elapsed <= em.emitEnd;
  }

  /**
   * @param {number} dt seconds
   * @returns {{ activeCount: number }}
   */
  function update(dt) {
    const step = Math.min(0.05, Math.max(0, dt));
    const active = activeEmitters();

    // One-shots: restart as soon as emission windows ended and nothing is left,
    // so editor preview does not sit empty waiting for lifetimeMax padding.
    const anyLooping = active.some(({ e }) => !(e.duration > 0));
    if (
      restartOneShots
      && !anyLooping
      && active.length > 0
      && activeCount === 0
      && elapsed > 0
      && active.every(({ e }) => elapsed > e.duration)
    ) {
      reset();
    }

    elapsed += step;

    for (const { e: em, index: ei } of active) {
      const looping = !(em.duration > 0);
      const withinDuration = looping || elapsed <= em.duration;
      const windowOk = withinEmitWindow(em);

      if (windowOk && withinDuration) {
        if (em.burstCount > 0) {
          if (em.burstInterval <= 0) {
            if (burstNext[ei] === 0) {
              emit(em, ei, em.burstCount);
              burstNext[ei] = Infinity;
            }
          } else if (elapsed >= burstNext[ei]) {
            emit(em, ei, em.burstCount);
            burstNext[ei] = elapsed + em.burstInterval;
          }
        }
        if (em.emissionRate > 0) {
          emitAcc[ei] = (emitAcc[ei] || 0) + em.emissionRate * step;
          const n = Math.floor(emitAcc[ei]);
          if (n > 0) {
            emitAcc[ei] -= n;
            emit(em, ei, n);
          }
        }
      }
    }

    let count = 0;
    for (let i = 0; i < max; i += 1) {
      if (!alive[i]) continue;
      const em = effect.emitters[emitterIndex[i]];
      if (!em || !em.enabled) {
        kill(i);
        continue;
      }
      ages[i] += step;
      if (ages[i] >= lifetimes[i]) {
        kill(i);
        continue;
      }
      const lifeT = ages[i] / lifetimes[i];
      const velMul = evalNumberCurve(em.velocityOverLife, lifeT);
      const drag = Math.max(0, em.drag);
      const damp = Math.exp(-drag * step);
      let vx = vel[i * 3] * damp;
      let vy = vel[i * 3 + 1] * damp + em.gravity * step;
      let vz = vel[i * 3 + 2] * damp;

      if (em.turbulence > 0) {
        const f = em.turbulenceFrequency;
        const t = elapsed * f + i * 0.37;
        vx += Math.sin(t * 1.7) * em.turbulence * step;
        vy += Math.cos(t * 1.3) * em.turbulence * step * 0.5;
        vz += Math.sin(t * 2.1 + 1.2) * em.turbulence * step;
      }

      vel[i * 3] = vx;
      vel[i * 3 + 1] = vy;
      vel[i * 3 + 2] = vz;
      positions[i * 3] += vx * velMul * step;
      positions[i * 3 + 1] += vy * velMul * step;
      positions[i * 3 + 2] += vz * velMul * step;
      angles[i] += angularVel[i] * step;
      writeVisual(i);
      count += 1;
    }
    activeCount = count;
    return { activeCount };
  }

  reset();

  return {
    maxParticles: max,
    positions,
    colors,
    sizes,
    angles,
    uvRects,
    update,
    reset,
    setDefinition,
    getActiveCount: () => activeCount,
    getEffect: () => effect,
  };
}

export { flipbookUvRect, normalizeParticleEmitterDefinition };
