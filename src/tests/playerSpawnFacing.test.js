import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { PlayerSpawnComponent } from '../components/PlayerSpawnComponent.js';
import {
  spawnYawDegreesFromRotation,
  yawOnlySpawnRotation,
} from '../core/spawnFacing.js';
import { resolvePlayerSpawnPose } from '../runtime/GameRuntime.js';

function playForward(yawDegrees) {
  const rad = yawDegrees * Math.PI / 180;
  return { x: -Math.sin(rad), z: -Math.cos(rad) };
}

describe('player spawn facing', () => {
  it('reads yaw 180 from the flipped euler saved on ragdoll-test-room', () => {
    const rotation = { x: -180, y: 7.016709298534876e-15, z: -180 };
    expect(spawnYawDegreesFromRotation(rotation)).toBeCloseTo(180, 5);
    expect(yawOnlySpawnRotation(rotation)).toEqual({ x: 0, y: expect.closeTo(180, 5), z: 0 });
  });

  it.each([0, 45, 90, 180, -135])('matches Play forward at yaw %s', (yaw) => {
    const facing = spawnYawDegreesFromRotation({ x: 0, y: yaw, z: 0 });
    const expected = playForward(yaw);
    const actual = playForward(facing);
    expect(actual.x).toBeCloseTo(expected.x, 6);
    expect(actual.z).toBeCloseTo(expected.z, 6);
  });

  it('starts Play looking along a flipped spawn, not along Euler Y', () => {
    const world = new World({ name: 'Spawn', schemaVersion: 2 });
    const spawn = new Actor({
      id: 'spawn',
      name: 'Player Start',
      transform: new Transform({
        position: { x: -300, y: 20, z: 280 },
        rotation: { x: -180, y: 0, z: -180 },
      }),
      components: [new PlayerSpawnComponent({ eyeHeight: 160 })],
    });
    world.addActor(spawn);

    const pose = resolvePlayerSpawnPose(world);
    expect(pose.position).toEqual({ x: -300, y: 20, z: 280 });
    expect(pose.yawDegrees).toBeCloseTo(180, 5);
    expect(pose.yawDegrees).not.toBeCloseTo(spawn.transform.rotation.y, 1);
  });

  it('includes parent yaw when the spawn is parented', () => {
    const world = new World({ name: 'Spawn', schemaVersion: 2 });
    world.addActor(new Actor({
      id: 'cell',
      name: 'Cell',
      transform: new Transform({
        position: { x: 500, y: 0, z: 200 },
        rotation: { x: 0, y: 90, z: 0 },
      }),
      components: [],
    }));
    world.addActor(new Actor({
      id: 'spawn',
      name: 'Player Start',
      parentId: 'cell',
      transform: new Transform({
        position: { x: 100, y: 20, z: 0 },
        rotation: { x: -180, y: 0, z: -180 },
      }),
      components: [new PlayerSpawnComponent({ eyeHeight: 160 })],
    }));

    // Parent yaw 90 plus a local facing of 180 looks along world yaw -90 (same as 270).
    expect(resolvePlayerSpawnPose(world).yawDegrees).toBeCloseTo(-90, 4);
  });
});
