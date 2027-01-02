/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { createPlayCombatHud } from '../runtime/play/playCombatHud.js';

describe('createPlayCombatHud', () => {
  /** @type {ReturnType<typeof createPlayCombatHud>|null} */
  let hud = null;

  afterEach(() => {
    hud?.dispose();
    hud = null;
  });

  it('builds crosshair + force slider + reset and reports force', () => {
    const parent = document.createElement('div');
    document.body.appendChild(parent);
    let resets = 0;
    hud = createPlayCombatHud({
      parent,
      force: 0.5,
      onReset: () => { resets += 1; },
    });
    expect(hud.el?.dataset.testid).toBe('play-combat-hud');
    expect(parent.querySelector('[data-testid="play-crosshair"]')).toBeTruthy();
    const resetBtn = parent.querySelector('[data-testid="play-npc-reset"]');
    expect(resetBtn).toBeTruthy();
    resetBtn.click();
    expect(resets).toBe(1);
    expect(hud.getForce()).toBeCloseTo(0.5, 5);
    hud.setForce(1.2);
    expect(hud.getForce()).toBeCloseTo(1.2, 5);
    hud.setVisible(false);
    expect(hud.isVisible()).toBe(false);
    parent.remove();
  });

  it('lets go of the Force slider after a drag, so Esc still stops Play', () => {
    hud = createPlayCombatHud({ parent: document.body });
    const slider = document.querySelector('input[type="range"]');
    slider.focus();
    expect(document.activeElement).toBe(slider);
    slider.dispatchEvent(new Event('pointerup', { bubbles: true }));
    expect(document.activeElement).not.toBe(slider);
  });
});
