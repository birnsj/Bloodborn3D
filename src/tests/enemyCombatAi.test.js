import { describe, expect, it } from 'vitest';
import {
  enemyReactionReady,
  playerInDetectionRange,
  playerVisibleFrom,
  updateEnemyReaction,
} from '../runtime/play/enemyCombatAi.js';
import { EnemyApproachInput } from '../runtime/play/enemyApproachInput.js';

describe('Enemy combat AI timers', () => {
  it('starts reaction only while the Player is in range and visible, then resets', () => {
    const entry = { reactionTime: 0.5, reactionElapsed: 0 };
    expect(playerInDetectionRange({ x: 0, z: 0 }, { x: 0, z: 4 }, 2000)).toBe(true);
    expect(playerInDetectionRange({ x: 0, z: 0 }, { x: 0, z: 25 }, 2000)).toBe(false);
    expect(playerVisibleFrom(
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 1, z: 4 },
      () => ({ distance: 1 }),
    )).toBe(false);
    updateEnemyReaction(entry, 0.3, true);
    expect(enemyReactionReady(entry)).toBe(false);
    updateEnemyReaction(entry, 0.3, true);
    expect(enemyReactionReady(entry)).toBe(true);
    updateEnemyReaction(entry, 0.1, false);
    expect(entry.reactionElapsed).toBe(0);
    expect(enemyReactionReady(entry)).toBe(false);
    const instant = { reactionTime: 0, reactionElapsed: 0 };
    updateEnemyReaction(instant, 0.016, false);
    expect(instant.reactionElapsed).toBe(0);
  });

  it('does not walk when the Player is outside Detection Range', () => {
    const input = new EnemyApproachInput();
    input.aimAt({
      from: { x: 0, y: 0.8, z: 0 },
      to: { x: 0, y: 0.8, z: 25 },
      currentYaw: 0,
      stopDistance: 1.8,
      detectionRange: 20,
    });
    expect(input.keys.has('KeyW')).toBe(false);
  });

  it('scales sampled move speed by the movement multiplier', () => {
    const input = new EnemyApproachInput();
    input.speedMultiplier = 0.7;
    input.keys.add('KeyW');
    const scaled = input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 450 });
    input.speedMultiplier = 1;
    const full = input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 450 });
    expect(scaled.wish.length()).toBeCloseTo(full.wish.length() * 0.7, 5);
  });
});
