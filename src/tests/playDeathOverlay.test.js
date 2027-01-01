/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { createPlayDeathOverlay, PLAY_DEATH_OVERLAY_TEXT } from '../runtime/play/playDeathOverlay.js';
import { PlayInput } from '../runtime/play/playInput.js';

describe('createPlayDeathOverlay', () => {
  /** @type {ReturnType<typeof createPlayDeathOverlay>|null} */
  let overlay = null;

  afterEach(() => {
    overlay?.dispose();
    overlay = null;
  });

  it('shows the restart prompt on the canvas host and hides it again', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    overlay = createPlayDeathOverlay({ parent });
    expect(overlay.el?.dataset.testid).toBe('play-death-overlay');
    expect(parent.querySelector('[data-testid="play-death-text"]')?.textContent)
      .toBe(PLAY_DEATH_OVERLAY_TEXT);
    expect(overlay.isVisible()).toBe(false);
    overlay.show();
    expect(overlay.isVisible()).toBe(true);
    expect(overlay.el.style.display).toBe('flex');
    overlay.hide();
    expect(overlay.isVisible()).toBe(false);
    parent.remove();
  });
});

describe('PlayInput.clearHeld', () => {
  it('drops held keys and queued actions without removing listeners', () => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const input = new PlayInput({ canvas });
    input.start();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
    expect(input.keys.has('KeyW')).toBe(true);
    expect(input.jumpQueued).toBe(true);
    expect(input.reloadQueued).toBe(true);
    input.clearHeld();
    expect(input.keys.size).toBe(0);
    expect(input.jumpQueued).toBe(false);
    expect(input.reloadQueued).toBe(false);
    expect(input.holsterQueued).toBe(false);
    expect(input.aimHeld).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', bubbles: true }));
    expect(input.keys.has('KeyA')).toBe(true);
    input.stop();
    canvas.remove();
  });
});
