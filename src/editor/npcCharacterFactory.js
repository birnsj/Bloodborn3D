import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { NpcCharacterComponent } from '../components/NpcCharacterComponent.js';
import { DEFAULT_ENEMY_MATERIAL_ID } from '../materials/hitParticleDefaults.js';
import { createId } from '../core/ids.js';
import { snapToGrid } from '../core/units.js';

/**
 * Place an NPC Character actor that references a Characters/ + Animations/ asset.
 */
export function createNpcCharacterActor({
  name,
  characterId = null,
  animationId = null,
  loop = true,
  materialId = DEFAULT_ENEMY_MATERIAL_ID,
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
    name: name || 'NPC Character',
    transform: new Transform({
      position: pos,
      rotation: { ...rotation },
      scale: { x: 1, y: 1, z: 1 },
    }),
  });
  actor.addComponent(new NpcCharacterComponent({
    characterId: characterId || null,
    animationId: animationId || null,
    loop: loop !== false,
    materialId: materialId || null,
  }));
  return actor;
}
