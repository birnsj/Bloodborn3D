/**
 * Play combat HUD: center crosshair + Force slider + Reset (session-only).
 * Pure DOM (no React) so editor Play and player.html share it.
 */
import { RAGDOLL_SHOVE_SPEED_PER_UNIT } from '../ragdoll/previewRagdoll.js';

const ROOT_STYLE = [
  'position:absolute',
  'inset:0',
  'z-index:35',
  'pointer-events:none',
  'user-select:none',
].join(';');

const CROSS_STYLE = [
  'position:absolute',
  'left:50%',
  'top:50%',
  'width:18px',
  'height:18px',
  'margin:-9px 0 0 -9px',
  'pointer-events:none',
].join(';');

const BAR_STYLE = [
  'position:absolute',
  'left:50%',
  'bottom:28px',
  'transform:translateX(-50%)',
  'display:flex',
  'align-items:center',
  'gap:10px',
  'padding:8px 12px',
  'border-radius:4px',
  'background:rgba(0,0,0,0.55)',
  'border:1px solid rgba(255,255,255,0.18)',
  'color:#e8f0ff',
  'font:600 12px/1.2 ui-sans-serif, system-ui, sans-serif',
  'pointer-events:auto',
].join(';');

const BUTTON_STYLE = [
  'appearance:none',
  'border:1px solid rgba(255,255,255,0.28)',
  'background:rgba(255,255,255,0.12)',
  'color:#e8f0ff',
  'font:600 12px/1 ui-sans-serif, system-ui, sans-serif',
  'padding:6px 10px',
  'border-radius:3px',
  'cursor:pointer',
].join(';');

function noopHud() {
  return {
    el: null,
    getForce() { return 0.68; },
    setForce() {},
    setVisible() {},
    setCrosshairVisible() {},
    isVisible() { return false; },
    dispose() {},
  };
}

/**
 * @param {{
 *   parent?: HTMLElement|null,
 *   canvas?: HTMLCanvasElement|null,
 *   force?: number,
 *   onForceChange?: (force: number) => void,
 *   onReset?: () => void,
 *   visible?: boolean,
 * }} [options]
 */
export function createPlayCombatHud({
  parent = null,
  canvas = null,
  force: startForce = 0.68,
  onForceChange = null,
  onReset = null,
  visible: startVisible = true,
} = {}) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return noopHud();
  }

  let force = Math.min(1.5, Math.max(0, Number(startForce) || 0.68));
  let visible = startVisible !== false;

  const host = parent
    || canvas?.parentElement
    || (typeof document !== 'undefined' ? document.body : null);
  if (!host) return noopHud();

  const root = document.createElement('div');
  root.className = 'bb-play-combat-hud';
  root.dataset.testid = 'play-combat-hud';
  root.style.cssText = ROOT_STYLE;
  root.style.display = visible ? 'block' : 'none';

  const cross = document.createElement('div');
  cross.className = 'bb-play-combat-hud__crosshair';
  cross.dataset.testid = 'play-crosshair';
  cross.setAttribute('aria-hidden', 'true');
  cross.style.cssText = CROSS_STYLE;
  cross.innerHTML = [
    '<svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">',
    '<path d="M9 1v5M9 12v5M1 9h5M12 9h5" stroke="#e8f0ff" stroke-width="1.5" stroke-linecap="round"/>',
    '<circle cx="9" cy="9" r="1.25" fill="#e8f0ff"/>',
    '</svg>',
  ].join('');

  const bar = document.createElement('div');
  bar.className = 'bb-play-combat-hud__bar';
  bar.style.cssText = BAR_STYLE;

  const forceWrap = document.createElement('label');
  forceWrap.className = 'bb-play-combat-hud__force';
  forceWrap.style.cssText = 'display:flex;align-items:center;gap:10px;';
  forceWrap.title = `${RAGDOLL_SHOVE_SPEED_PER_UNIT} m/s per Force unit`;

  const forceLabel = document.createElement('span');
  forceLabel.textContent = 'Force';

  const range = document.createElement('input');
  range.type = 'range';
  range.min = '0';
  range.max = '1.5';
  range.step = '0.01';
  range.value = String(force);
  range.setAttribute('aria-label', 'Ragdoll force');
  range.style.width = '140px';
  range.style.cursor = 'pointer';

  const valueEl = document.createElement('span');
  valueEl.dataset.testid = 'play-force-value';
  valueEl.style.minWidth = '2.5em';
  valueEl.textContent = force.toFixed(2);

  const applyForce = (next) => {
    force = Math.min(1.5, Math.max(0, Number(next) || 0));
    range.value = String(force);
    valueEl.textContent = force.toFixed(2);
    try { onForceChange?.(force); } catch { /* ignore */ }
  };

  range.addEventListener('input', () => applyForce(range.value));
  range.addEventListener('pointerup', () => range.blur()); // A focused field would swallow Esc.
  // Keep pointer lock: do not let chrome clicks bubble to canvas unlock flows.
  const stopChromeBubble = (e) => e.stopPropagation();
  range.addEventListener('mousedown', stopChromeBubble);
  range.addEventListener('pointerdown', stopChromeBubble);

  forceWrap.append(forceLabel, range, valueEl);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'bb-play-combat-hud__reset';
  resetBtn.dataset.testid = 'play-npc-reset';
  resetBtn.textContent = 'Reset NPCs';
  resetBtn.title = 'Stand all NPCs back up and restart their clips';
  resetBtn.style.cssText = BUTTON_STYLE;
  resetBtn.addEventListener('mousedown', stopChromeBubble);
  resetBtn.addEventListener('pointerdown', stopChromeBubble);
  resetBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    resetBtn.blur?.(); // Space is jump: it must not press Reset again.
    try { onReset?.(); } catch { /* ignore */ }
  });

  bar.append(forceWrap, resetBtn);
  root.append(cross, bar);
  host.appendChild(root);

  return {
    el: root,
    getForce() { return force; },
    setForce(next) { applyForce(next); },
    setVisible(on) {
      visible = Boolean(on);
      root.style.display = visible ? 'block' : 'none';
    },
    setCrosshairVisible(on) {
      cross.style.visibility = on ? '' : 'hidden';
    },
    isVisible() { return visible; },
    dispose() {
      try { root.remove(); } catch { /* ignore */ }
    },
  };
}
