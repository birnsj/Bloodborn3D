import './staticRapier.js';
import { installSuppressNativeContextMenu } from '../core/suppressNativeContextMenu.js';
import { startPlayer } from './startPlayer.js';
import { PlayerBootError, resolvePlayerBootLevel } from './resolvePlayerBootLevel.js';
import { createPlayerBootOverlay } from './playerBootOverlay.js';
import { playerBootProgress } from './playerBootProgress.js';
import { playControlsPrompt } from '../runtime/play/playAim.js';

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

const bootOverlay = createPlayerBootOverlay();
bootOverlay.update(playerBootProgress({}));
show('');

(async () => {
  let levelName = null;
  try {
    const boot = await resolvePlayerBootLevel();
    levelName = boot.levelName;
    const runtime = await startPlayer({
      canvas,
      levelName,
      onProgress: (progress) => bootOverlay.update(progress),
      holdForStart: true,
    });
    window.__bbPlayer = runtime; // Handle for debugging and browser acceptance checks.
    window.__bbPlayerLevel = levelName;
    window.addEventListener('resize', () => runtime.setSize(window.innerWidth, window.innerHeight));
    bootOverlay.showStart();
    await bootOverlay.waitForStart();
    runtime.resumePlayAudio();
    runtime.setStartHold(false);
    bootOverlay.hide();
    show(playControlsPrompt(runtime.player));
    canvas.addEventListener('click', () => show(''), { once: true });
  } catch (err) {
    console.error(err);
    bootOverlay.hide();
    show(formatBootError(err, levelName), true);
  }
})();
