import { describe, expect, it } from 'vitest';
import {
  isFacingTarget,
  rayHitsVerticalCapsule,
  resolveEnemyShot,
  weaponRangeMeters,
} from '../runtime/play/enemyWeaponFire.js';

describe('enemy weapon fire rules', () => {
  it('requires facing the player', () => {
    const from = { x: 0, y: 0.8, z: 0 };
    const to = { x: 0, y: 0.8, z: 1.8 };
    expect(isFacingTarget(Math.PI, from, to)).toBe(true);
    expect(isFacingTarget(0, from, to)).toBe(false);
  });

  it('converts authored range and hits the Player capsule inside that range', () => {
    expect(weaponRangeMeters(200)).toBeCloseTo(2, 6);
    expect(weaponRangeMeters(2000)).toBeCloseTo(20, 6);
    const hit = rayHitsVerticalCapsule(
      { x: 0, y: 0.8, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0.8, z: 1.8 },
      0.5,
      0.3,
      2,
    );
    expect(hit?.distance).toBeGreaterThan(1.4);
    expect(hit?.distance).toBeLessThan(1.8);
    const far = rayHitsVerticalCapsule(
      { x: 0, y: 0.8, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 0.8, z: 4 },
      0.5,
      0.3,
      2,
    );
    expect(far).toBeNull();
  });

  it('blocks a Player hit when a wall is closer', () => {
    const volume = { center: { x: 0, y: 0.8, z: 1.8 }, halfHeight: 0.5, radius: 0.3 };
    const clear = resolveEnemyShot({
      origin: { x: 0, y: 0.8, z: 0 },
      target: volume.center,
      rangeMeters: 2,
      playerVolume: volume,
      worldHit: null,
    });
    expect(clear.kind).toBe('player');
    const blocked = resolveEnemyShot({
      origin: { x: 0, y: 0.8, z: 0 },
      target: volume.center,
      rangeMeters: 2,
      playerVolume: volume,
      worldHit: { distance: 0.4, actor: { id: 'wall' } },
    });
    expect(blocked.kind).toBe('world');
  });
});
