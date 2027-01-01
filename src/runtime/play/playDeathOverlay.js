/**
 * Play death overlay: "You Died — Press Enter to Restart".
 * Pure DOM so editor Play and player.html share it.
 */

export const PLAY_DEATH_OVERLAY_TEXT = 'You Died — Press Enter to Restart';

const ROOT_STYLE = [
  'position:absolute',
  'inset:0',
  'z-index:40',
  'display:none',
  'align-items:center',
  'justify-content:center',
  'background:rgba(0,0,0,0.55)',
  'pointer-events:none',
  'user-select:none',
].join(';');

const TEXT_STYLE = [
  'color:#f2e6e6',
  'font:700 28px/1.3 ui-sans-serif, system-ui, sans-serif',
  'text-align:center',
  'padding:16px 24px',
  'text-shadow:0 2px 12px rgba(0,0,0,0.8)',
].join(';');

function noopOverlay() {
  return {
    el: null,
    show() {},
    hide() {},
    isVisible() { return false; },
    dispose() {},
  };
}

/**
 * @param {{
 *   parent?: HTMLElement|null,
 *   canvas?: HTMLCanvasElement|null,
 * }} [options]
 */
export function createPlayDeathOverlay({
  parent = null,
  canvas = null,
} = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return noopOverlay();
  }

  const host = parent
    || canvas?.parentElement
    || (typeof document !== 'undefined' ? document.body : null);
  if (!host) return noopOverlay();

  const root = document.createElement('div');
  root.className = 'bb-play-death-overlay';
  root.dataset.testid = 'play-death-overlay';
  root.style.cssText = ROOT_STYLE;

  const text = document.createElement('div');
  text.className = 'bb-play-death-overlay__text';
  text.dataset.testid = 'play-death-text';
  text.style.cssText = TEXT_STYLE;
  text.textContent = PLAY_DEATH_OVERLAY_TEXT;
  root.appendChild(text);
  host.appendChild(root);

  let visible = false;

  return {
    el: root,
    show() {
      visible = true;
      root.style.display = 'flex';
    },
    hide() {
      visible = false;
      root.style.display = 'none';
    },
    isVisible() {
      return visible;
    },
    dispose() {
      visible = false;
      try { root.remove(); } catch { /* ignore */ }
    },
  };
}
