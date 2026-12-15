/**
 * Lightweight FPS / frame-time readout for Play and the editor viewport.
 * Pure DOM (no React) so the standalone player can use it.
 */

const STYLE = [
  'position:absolute',
  'top:8px',
  // Clear floating tool windows that dock against the left viewport edge.
  'left:48px',
  'z-index:40',
  'pointer-events:none',
  'font:600 12px/1.2 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  'letter-spacing:0.02em',
  'color:#e8f0ff',
  'background:rgba(0,0,0,0.55)',
  'border:1px solid rgba(255,255,255,0.18)',
  'border-radius:3px',
  'padding:5px 8px',
  'white-space:nowrap',
  'user-select:none',
  'max-width:min(92vw, 520px)',
  'overflow:hidden',
  'text-overflow:ellipsis',
].join(';');

/** Short label for the WebGL renderer string (helps catch iGPU vs discrete). */
export function shortGpuLabel(rendererInfo) {
  const raw = String(rendererInfo || '').trim();
  if (!raw) return '';
  const nvidia = raw.match(/NVIDIA[^\)]*?((?:GeForce|RTX|GTX|Quadro)[^,\)]*)/i);
  if (nvidia) return nvidia[1].replace(/\s+/g, ' ').trim();
  const amd = raw.match(/AMD[^\)]*?((?:Radeon)[^,\)]*)/i);
  if (amd) return amd[1].replace(/\s+/g, ' ').trim();
  const intel = raw.match(/Intel[^\)]*?((?:Arc|UHD|Iris|HD)[^,\)]*)/i);
  if (intel) return `Intel ${intel[1]}`.replace(/\s+/g, ' ').trim();
  return raw.length > 36 ? `${raw.slice(0, 34)}…` : raw;
}

/**
 * @param {{
 *   parent?: HTMLElement|null,
 *   canvas?: HTMLCanvasElement|null,
 *   getGpuInfo?: () => string|null,
 *   visible?: boolean,
 * }} [options]
 * @returns {{
 *   tick: (now?: number) => void,
 *   setVisible: (on: boolean) => void,
 *   isVisible: () => boolean,
 *   dispose: () => void,
 *   el: HTMLElement|null,
 * }}
 */
function noopOverlay() {
  return {
    el: null,
    setVisible() {},
    isVisible() { return false; },
    tick() {},
    dispose() {},
  };
}

export function createFpsOverlay({
  parent = null,
  canvas = null,
  getGpuInfo = null,
  visible: startVisible = false,
} = {}) {
  // Node vitest stubs may define `document` without a real DOM factory.
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return noopOverlay();
  }

  const el = document.createElement('div');
  el.className = 'bb-fps-overlay';
  el.dataset.testid = 'fps-overlay';
  el.setAttribute('aria-live', 'off');
  el.style.cssText = STYLE;
  el.textContent = '— FPS';

  const host = parent
    || canvas?.parentElement
    || document.body
    || null;
  if (host) {
    const computed = typeof getComputedStyle === 'function' ? getComputedStyle(host) : null;
    if (computed && computed.position === 'static') {
      host.style.position = 'relative';
    }
    host.appendChild(el);
  }

  let frames = 0;
  let windowStart = null;
  let visible = Boolean(startVisible);
  let gpuLabel = '';
  el.style.display = visible ? '' : 'none';

  const resolveGpu = () => {
    if (gpuLabel) return;
    try {
      const info = typeof getGpuInfo === 'function' ? getGpuInfo() : null;
      gpuLabel = shortGpuLabel(info);
    } catch {
      gpuLabel = '';
    }
  };

  return {
    el,
    setVisible(on) {
      visible = Boolean(on);
      el.style.display = visible ? '' : 'none';
      if (!visible) {
        frames = 0;
        windowStart = null;
      }
    },
    isVisible() {
      return visible;
    },
    /**
     * Call once per animation frame with `performance.now()` (or rAF timestamp).
     * Updates the label about twice a second so the digits are readable.
     */
    tick(now = performance.now()) {
      if (!visible) return;
      if (windowStart == null) windowStart = now;
      frames += 1;
      const elapsed = now - windowStart;
      if (elapsed < 500) return;
      resolveGpu();
      const fps = (frames * 1000) / elapsed;
      const ms = elapsed / frames;
      el.textContent = gpuLabel
        ? `${fps.toFixed(0)} FPS · ${ms.toFixed(1)} ms · ${gpuLabel}`
        : `${fps.toFixed(0)} FPS · ${ms.toFixed(1)} ms`;
      frames = 0;
      windowStart = now;
    },
    dispose() {
      el.remove();
    },
  };
}
