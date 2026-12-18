import './staticRapier.js';
import { installSuppressNativeContextMenu } from '../core/suppressNativeContextMenu.js';
import { startPlayer } from './startPlayer.js';
import { PlayerBootError, resolvePlayerBootLevel } from './resolvePlayerBootLevel.js';

installSuppressNativeContextMenu();

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function show(text, isError = false) {
  status.textContent = text;
  status.hidden = !text;
  status.dataset.error = isError ? 'true' : 'false';
}

function formatBootError(err, levelName) {
  if (err instanceof PlayerBootError) return err.message;
  const label = levelName || 'the Starting Map';
  const detail = err?.message || String(err);
  if (/Failed to load level|404/i.test(detail)) {
    return `Could not load map "${label}". Check Game Settings → Starting Map, or that the level file still exists.`;
  }
  return `Could not start "${label}": ${detail}`;
}

show('Loading…');

(async () => {
  let levelName = null;
  try {
    const boot = await resolvePlayerBootLevel();
    levelName = boot.levelName;
    show(`Loading ${levelName}…`);
    const runtime = await startPlayer({ canvas, levelName });
    show('Click to capture the mouse. WASD to move, Space to jump, Esc to release.');
    canvas.addEventListener('click', () => show(''), { once: true });
    window.addEventListener('resize', () => runtime.setSize(window.innerWidth, window.innerHeight));
    window.__bbPlayer = runtime; // Handle for debugging and browser acceptance checks.
    window.__bbPlayerLevel = levelName;
  } catch (err) {
    console.error(err);
    show(formatBootError(err, levelName), true);
  }
})();
