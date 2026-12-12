/**
 * CPU particle simulation for the Particle Editor preview.
 * Engine-neutral definition in; typed arrays out. No Three.js.
 */

function hexToRgb(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function randRange(a, b) {
  return a + Math.random() * (b - a);
}

/**
 * @param {import('./ParticleSystemDefinition.js').ParticleSystemDefinition} def
 */
export function createParticleSim(def) {
  const max = Math.max(1, Math.min(4096, Math.round(def.maxParticles || 256)));
  const positions = new Float32Array(max * 3);
  const colors = new Float32Array(max * 4);
  const sizes = new Float32Array(max);
  const ages = new Float32Array(max);
  const lifetimes = new Float32Array(max);
  const vel = new Float32Array(max * 3);
  const alive = new Uint8Array(max);

  let emitAcc = 0;
  let elapsed = 0;
  let burstDone = false;
  let activeCount = 0;

  function spawn(i) {
    const lifetime = Math.max(
      0.05,
      def.lifetime * (1 - def.lifetimeRandom * 0.5 + Math.random() * def.lifetimeRandom),
    );
    const speed = Math.max(
      0,
      def.speed * (1 - def.speedRandom * 0.5 + Math.random() * def.speedRandom),
    );
    const spreadRad = (def.spread * Math.PI) / 180;
    const yaw = Math.random() * Math.PI * 2;
    const pitch = randRange(0, spreadRad);
    const dirX = Math.sin(pitch) * Math.cos(yaw);
    const dirY = Math.cos(pitch);
    const dirZ = Math.sin(pitch) * Math.sin(yaw);

    positions[i * 3] = 0;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = 0;
    vel[i * 3] = dirX * speed;
    vel[i * 3 + 1] = dirY * speed;
    vel[i * 3 + 2] = dirZ * speed;
    ages[i] = 0;
    lifetimes[i] = lifetime;
    alive[i] = 1;
  }

  function kill(i) {
    alive[i] = 0;
    sizes[i] = 0;
    colors[i * 4 + 3] = 0;
    positions[i * 3] = 0;
    positions[i * 3 + 1] = -9999;
    positions[i * 3 + 2] = 0;
  }

  function findSlot() {
    for (let i = 0; i < max; i += 1) {
      if (!alive[i]) return i;
    }
    return -1;
  }

  function emit(count) {
    let spawned = 0;
    for (let n = 0; n < count; n += 1) {
      const i = findSlot();
      if (i < 0) break;
      spawn(i);
      spawned += 1;
    }
    return spawned;
  }

  function writeVisual(i) {
    const life = lifetimes[i] || 1;
    const t = Math.min(1, ages[i] / life);
    const [sr, sg, sb] = hexToRgb(def.startColor);
    const [er, eg, eb] = hexToRgb(def.endColor);
    colors[i * 4] = lerp(sr, er, t);
    colors[i * 4 + 1] = lerp(sg, eg, t);
    colors[i * 4 + 2] = lerp(sb, eb, t);
    colors[i * 4 + 3] = lerp(def.startOpacity, def.endOpacity, t);
    sizes[i] = lerp(def.startSize, def.endSize, t);
  }

  function reset() {
    elapsed = 0;
    emitAcc = 0;
    burstDone = false;
    activeCount = 0;
    for (let i = 0; i < max; i += 1) kill(i);
  }

  function setDefinition(next) {
    def = next;
    // Keep live particles; clamp pool is fixed at create time.
  }

  /**
   * @param {number} dt seconds
   * @returns {{ activeCount: number }}
   */
  function update(dt) {
    const step = Math.min(0.05, Math.max(0, dt));
    elapsed += step;

    const looping = !(def.duration > 0);
    const withinDuration = looping || elapsed <= def.duration;

    if (!burstDone && def.burstCount > 0) {
      emit(def.burstCount);
      burstDone = true;
    }

    if (withinDuration && def.emissionRate > 0) {
      emitAcc += def.emissionRate * step;
      const n = Math.floor(emitAcc);
      if (n > 0) {
        emitAcc -= n;
        emit(n);
      }
    } else if (!looping && elapsed > def.duration + def.lifetime * (1 + def.lifetimeRandom)) {
      reset();
    }

    const drag = Math.max(0, def.drag);
    const gravity = def.gravity;
    let count = 0;
    for (let i = 0; i < max; i += 1) {
      if (!alive[i]) continue;
      ages[i] += step;
      if (ages[i] >= lifetimes[i]) {
        kill(i);
        continue;
      }
      const damp = Math.exp(-drag * step);
      vel[i * 3] *= damp;
      vel[i * 3 + 1] = vel[i * 3 + 1] * damp + gravity * step;
      vel[i * 3 + 2] *= damp;
      positions[i * 3] += vel[i * 3] * step;
      positions[i * 3 + 1] += vel[i * 3 + 1] * step;
      positions[i * 3 + 2] += vel[i * 3 + 2] * step;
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
    update,
    reset,
    setDefinition,
    getActiveCount: () => activeCount,
  };
}
