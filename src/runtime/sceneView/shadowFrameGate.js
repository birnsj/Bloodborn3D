/**
 * Shadow maps are camera independent, but Three.js refreshes them on every `renderer.render` while
 * `shadowMap.autoUpdate` is true. A frame with a composer, SSR and planar reflectors calls `render`
 * about 16 times, and measured 10 of those redrew every shadow map (test-room, 2026-12-13).
 *
 * The gate lets the first shadow update inside a frame run and skips the rest. Outside a frame
 * (thumbnail bakes, one-off captures) it does nothing, so those still get a fresh shadow map.
 *
 * On top of that, a static cache skips the one remaining update when nothing that a shadow map
 * depends on has changed (lights, shadow casters and their transforms, geometry, materials). A scene
 * with skinned or morphing casters is treated as always changing. A forced `needsUpdate` always draws.
 *
 * It wraps `renderer.shadowMap.render` only and never edits the scene.
 */
import { ShadowSignature } from './shadowSignature.js';

const GATE_KEY = Symbol.for('bloodbound.shadowFrameGate');

/**
 * @param {{ shadowMap: { render: Function, enabled?: boolean, autoUpdate?: boolean, needsUpdate?: boolean } }} renderer
 * @returns {{ beginFrame: () => void, endFrame: () => void, stats: { executed: number, skipped: number }, enabled: boolean }}
 */
export function installShadowFrameGate(renderer) {
  const shadowMap = renderer?.shadowMap;
  if (!shadowMap || typeof shadowMap.render !== 'function') return null;
  if (shadowMap[GATE_KEY]) return shadowMap[GATE_KEY];

  const original = shadowMap.render;
  const signature = new ShadowSignature();
  const gate = {
    enabled: true,
    /** Skip the frame's update when no shadow input changed. Off keeps one update per frame. */
    cacheEnabled: true,
    depth: 0,
    renderedThisFrame: false,
    stats: { executed: 0, skipped: 0, cached: 0 },
    beginFrame() {
      if (this.depth === 0) this.renderedThisFrame = false;
      this.depth += 1;
    },
    endFrame() {
      this.depth = Math.max(0, this.depth - 1);
    },
  };

  shadowMap.render = function gatedShadowRender(...args) {
    if (gate.enabled && gate.depth > 0 && gate.renderedThisFrame) {
      // A forced request (needsUpdate) that arrives after the frame's update is left set,
      // so the next frame refreshes once. It is not lost.
      gate.stats.skipped += 1;
      return undefined;
    }
    const willDraw = Boolean(this.enabled && (this.autoUpdate || this.needsUpdate));
    const [lights, scene] = args;
    // Composer / empty passes call shadowMap.render with no lights. That is not the
    // frame's shadow update: treating it as one lets the static cache skip the later
    // call that actually has the Directional Sun, so disposed maps never come back.
    if (!lights?.length) {
      return original.apply(this, args);
    }
    if (willDraw && gate.enabled && gate.cacheEnabled && gate.depth > 0 && scene && lights) {
      const unchanged = signature.sample(scene, lights, this);
      // A missing map is not a stable cache hit: Play/Stop disposes maps, and caching that
      // empty state would skip the redraw that allocates them again.
      const mapsReady = lights.every((light) => !light?.castShadow || light.shadow?.map);
      // A forced update draws even when nothing changed; the sample above has still recorded it.
      if (unchanged && mapsReady && !this.needsUpdate) {
        gate.renderedThisFrame = true;
        gate.stats.cached += 1;
        return undefined;
      }
    }
    const result = original.apply(this, args);
    if (willDraw) {
      gate.renderedThisFrame = true;
      gate.stats.executed += 1;
    }
    return result;
  };
  shadowMap[GATE_KEY] = gate;
  return gate;
}

/** The installed gate, or null. */
export function getShadowFrameGate(renderer) {
  return renderer?.shadowMap?.[GATE_KEY] || null;
}

/**
 * Run `fn` as one frame: shadow maps refresh at most once inside it.
 * @template T
 * @param {object} renderer
 * @param {() => T} fn
 * @returns {T}
 */
export function runInShadowFrame(renderer, fn) {
  const gate = getShadowFrameGate(renderer);
  if (!gate) return fn();
  gate.beginFrame();
  try {
    return fn();
  } finally {
    gate.endFrame();
  }
}
