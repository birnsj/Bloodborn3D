import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { levelFixturePath } from './helpers/fixturePaths.js';

describe('ragdoll-test-room shadow contact', () => {
  const raw = JSON.parse(readFileSync(levelFixturePath('ragdoll-test-room.json'), 'utf8'));

  it('keeps the directional sun shadow bias at 0 so wall-floor contact stays dark', () => {
    const world = deserializeLevel(raw);
    const sun = world.actors.find((actor) => actor.name === 'Directional Sun');
    expect(sun).toBeTruthy();
    const light = sun.getComponent('Light');
    expect(light?.lightType).toBe('directional');
    expect(light?.castShadow).toBe(true);
    expect(light?.shadowBias).toBe(0);
    expect(light?.shadowNormalBias).toBe(0);
  });
});
