/**
 * Character Prefab mesh actors. Skeletal and static meshes share StaticMesh data;
 * the skeletal tag only filters the Avatars picker.
 */
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { StaticMeshComponent } from '../components/StaticMeshComponent.js';
import { createId } from '../core/ids.js';

export const CHARACTER_PREFAB_SKELETAL_TAG = 'skeletal';

export function isCharacterPrefabSkeletalActor(actor) {
  const tags = Array.isArray(actor?.tags) ? actor.tags : [];
  return tags.includes(CHARACTER_PREFAB_SKELETAL_TAG);
}

export function createCharacterPrefabMeshActor({
  skeletal = false,
  assetId = null,
  name = null,
  parentId = null,
  position = { x: 0, y: 0, z: 0 },
} = {}) {
  const label = String(name || (skeletal ? 'Skeletal Mesh' : 'Static Mesh')).trim()
    || (skeletal ? 'Skeletal Mesh' : 'Static Mesh');
  return new Actor({
    id: createId('actor'),
    name: label,
    parentId: parentId || null,
    transform: new Transform({
      position: { ...position },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }),
    tags: skeletal ? ['mesh', CHARACTER_PREFAB_SKELETAL_TAG] : ['mesh', 'prop'],
    components: [
      new StaticMeshComponent({
        id: createId('comp'),
        assetId: assetId || null,
        collidable: false,
        collisionType: 'none',
      }),
    ],
  });
}
