import './staticRapier.js';
/**
 * Entry for play-window.html — Play in a popup at a fixed size.
 * Must not import editor / React UI (architectureBoundaries).
 */

import { installSuppressNativeContextMenu } from '../core/suppressNativeContextMenu.js';
import { startPlayer } from './startPlayer.js';
import { playControlsPrompt } from '../runtime/play/playAim.js';
import { takePlayWindowPayload } from './playWindowPayload.js';
import { createPlayerBootOverlay } from './playerBootOverlay.js';
import { playerBootProgress } from './playerBootProgress.js';
import {
  applyPlayWindowCanvasFrame,
  layoutPlayWindowFrame,
} from './playWindowLayout.js';
import { resizePlayWindowToClient } from './playWindowSize.js';

installSuppressNativeContextMenu();

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const chrome = document.getElementById('chrome');
const params = new URLSearchParams(window.location.search);
const payloadId = params.get('id');

function show(text, isError = false) {
  if (!status) return;
  status.textContent = text;
  status.hidden = !text;
  status.dataset.error = isError ? 'true' : 'false';
}

function enforceClientSize(targetW, targetH) {
  resizePlayWindowToClient(window, targetW, targetH);
}

function syncFixedFrame(runtime, targetW, targetH) {
  const frame = layoutPlayWindowFrame(
    window.innerWidth,
    window.innerHeight,
    targetW,
    targetH,
    { fillWindow: false },
  );
  applyPlayWindowCanvasFrame(canvas, frame);
  runtime.setSize(frame.bufferWidth, frame.bufferHeight);
  return frame;
}

async function main() {
  const bootOverlayEarly = createPlayerBootOverlay();
  if (!payloadId) {
    bootOverlayEarly.hide();
    show('Missing Play window id.', true);
    return;
  }
  const payload = takePlayWindowPayload(payloadId);
  if (!payload?.levelData) {
    bootOverlayEarly.hide();
    show('Play payload missing or expired. Start Play again from the editor.', true);
    return;
  }

  const targetW = Math.max(320, Math.round(Number(payload.width) || 1280));
  const targetH = Math.max(240, Math.round(Number(payload.height) || 720));
  const label = payload.label || `${targetW}×${targetH}`;
  if (chrome) chrome.textContent = `Play · ${label}`;
  document.title = `BloodBound — ${label}`;

  // Size the *client* area to the preset (not the whole monitor). Large displays
  // must not leave a maximized black shell around a 1080 frame.
  enforceClientSize(targetW, targetH);
  requestAnimationFrame(() => enforceClientSize(targetW, targetH));

  const bootOverlay = createPlayerBootOverlay();
  bootOverlay.update(playerBootProgress({}));
  show('');

  try {
    const runtime = await startPlayer({
      canvas,
      levelName: payload.levelName || 'untitled',
      levelData: payload.levelData,
      quality: payload.quality ?? null,
      onProgress: (progress) => bootOverlay.update(progress),
      holdForStart: true,
    });
    enforceClientSize(targetW, targetH);
    syncFixedFrame(runtime, targetW, targetH);
    window.__bbPlayer = runtime;
    window.addEventListener('resize', () => {
      syncFixedFrame(runtime, targetW, targetH);
    });
    bootOverlay.showStart();
    await bootOverlay.waitForStart();
    runtime.resumePlayAudio();
    runtime.setStartHold(false);
    bootOverlay.hide();
    show(`${playControlsPrompt(runtime.player)} Close the window to stop.`);
    canvas.addEventListener('click', () => show(''), { once: true });
    // Chrome metrics settle after first paint — nudge once more.
    window.setTimeout(() => {
      enforceClientSize(targetW, targetH);
      syncFixedFrame(runtime, targetW, targetH);
    }, 120);
  } catch (err) {
    console.error(err);
    bootOverlay.hide();
    show(`Could not start Play window: ${err.message || err}`, true);
  }
}

void main();
