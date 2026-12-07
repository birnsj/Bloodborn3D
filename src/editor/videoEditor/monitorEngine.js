/**
 * Turns monitor layers into media elements and keeps them in step with the playhead.
 *
 * The preview is approximate by design: separate media elements cannot be frame-locked.
 * Export (ffmpeg) is the source of truth. While playing, each element runs natively and is
 * only re-seeked when it drifts; while paused every element is parked on the exact frame.
 */
const DRIFT_PLAYING_SEC = 0.3;
const MAX_POOL = 16;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class MonitorEngine {
  /** @param {HTMLElement} container */
  constructor(container) {
    this.container = container;
    this.pool = new Map();
    this.tick = 0;
  }

  create(layer) {
    const el = document.createElement(layer.kind === 'video' ? 'video' : 'audio');
    el.preload = 'auto';
    if (layer.kind === 'video') {
      el.playsInline = true;
      el.className = 'bb-ve-monitor__layer';
      this.container.appendChild(el);
    }
    el.dataset.kind = layer.kind;
    return el;
  }

  /**
   * @param {Array} layers from computeMonitorLayers
   * @param {{ playing: boolean, shuttle: number, fps: number }} play
   */
  sync(layers, { playing, shuttle, fps }) {
    this.tick += 1;
    const forward = playing && shuttle > 0;
    const seen = new Set();
    for (const layer of layers) {
      seen.add(layer.key);
      let el = this.pool.get(layer.key);
      if (!el) {
        el = this.create(layer);
        this.pool.set(layer.key, el);
      }
      el.lastUsed = this.tick;
      if (el.dataset.src !== layer.src) {
        el.src = layer.src;
        el.dataset.src = layer.src;
      }
      if (layer.kind === 'video') {
        el.style.display = 'block';
        el.style.opacity = String(layer.opacity);
        el.style.zIndex = String(layer.z);
      }
      el.volume = clamp(layer.volume, 0, 1);
      el.muted = layer.volume <= 0;
      if (forward) {
        el.playbackRate = clamp(layer.rate * shuttle, 0.0625, 16);
        if (Math.abs(el.currentTime - layer.time) > DRIFT_PLAYING_SEC) el.currentTime = layer.time;
        if (el.paused) el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - layer.time) > 0.5 / fps) el.currentTime = layer.time;
      }
    }
    for (const [key, el] of this.pool) {
      if (seen.has(key)) continue;
      if (!el.paused) el.pause();
      if (el.dataset.kind === 'video') el.style.display = 'none';
    }
    this.trim();
  }

  /** Drop the least recently used idle elements so long sessions do not pile up decoders. */
  trim() {
    if (this.pool.size <= MAX_POOL) return;
    const idle = [...this.pool.entries()]
      .filter(([, el]) => el.lastUsed !== this.tick)
      .sort((a, b) => (a[1].lastUsed || 0) - (b[1].lastUsed || 0));
    for (const [key, el] of idle.slice(0, this.pool.size - MAX_POOL)) {
      this.destroy(el);
      this.pool.delete(key);
    }
  }

  destroy(el) {
    el.pause();
    el.removeAttribute('src');
    el.load();
    el.remove();
  }

  dispose() {
    for (const el of this.pool.values()) this.destroy(el);
    this.pool.clear();
  }
}
