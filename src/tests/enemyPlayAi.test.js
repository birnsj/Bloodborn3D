import { describe, expect, it } from 'vitest';
import {
  ENEMY_APPROACH_STOP_METERS,
  EnemyApproachInput,
  yawTowardPoint,
} from '../runtime/play/enemyApproachInput.js';

describe('Enemy approach input', () => {
  it('faces the Play forward convention toward the player', () => {
    const yaw = yawTowardPoint({ x: 0, z: 0 }, { x: 0, z: -2 });
    expect(yaw).toBeCloseTo(0, 5);
    const left = yawTowardPoint({ x: 0, z: 0 }, { x: -2, z: 0 });
    expect(Math.sin(left)).toBeCloseTo(1, 5);
  });

  it('walks forward while farther than the stop distance and stops inside it', () => {
    const input = new EnemyApproachInput();
    input.start();
    input.aimAt({
      from: { x: 0, y: 0.8, z: -4 },
      to: { x: 0, y: 0.8, z: 0 },
      currentYaw: 0,
    });
    expect(input.keys.has('KeyW')).toBe(true);
    input.consumeLookDelta();
    const moving = input.sampleMovement(1 / 60, 0, { moveSpeedEditorUnits: 450 });
    expect(moving.wish.length()).toBeGreaterThan(0);

    input.aimAt({
      from: { x: 0, y: 0.8, z: -(ENEMY_APPROACH_STOP_METERS - 0.2) },
      to: { x: 0, y: 0.8, z: 0 },
      currentYaw: Math.PI,
    });
    expect(input.keys.has('KeyW')).toBe(false);
    const stopped = input.sampleMovement(1 / 60, Math.PI, { moveSpeedEditorUnits: 450 });
    expect(stopped.wish.length()).toBe(0);
  });

  it('does not listen for human input', () => {
    const input = new EnemyApproachInput();
    expect(typeof input.start).toBe('function');
    input.start();
    expect(input.consumeJump()).toBe(false);
    expect(input.isAimHeld()).toBe(false);
  });
});
