import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { ParticleEmitterComponent } from '../components/ParticleEmitterComponent.js';
import { createId } from '../core/ids.js';
import { snapToGrid } from '../core/units.js';

/**
 * Place a Particle Emitter actor that references a Particles/ asset (or none yet).
 */
export function createParticleEmitterActor({
  name,
  particleAssetId = null,
  position = { x: 0, y: 0, z: 0 },
  rotation = { x: 0, y: 0, z: 0 },
  gridSize = 25,
  snapY = true,
} = {}) {
  const g = gridSize > 0 ? gridSize : 25;
  const pos = {
    x: snapToGrid(position.x, g),
    y: snapY ? snapToGrid(position.y, g) : position.y,
    z: snapToGrid(position.z, g),
  };

  const actor = new Actor({
    id: createId('actor'),
    name: name || 'Particle Emitter',
    transform: new Transform({
      position: pos,
      rotation: { ...rotation },
      scale: { x: 1, y: 1, z: 1 },
    }),
  });
  actor.addComponent(new ParticleEmitterComponent({
    particleAssetId: particleAssetId || null,
  }));
  return actor;
}
