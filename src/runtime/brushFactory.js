import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';
import { createId } from '../core/ids.js';
import { planDuplicatedSockets } from '../prefabs/prefabSocketParenting.js';
import {
  snapToGrid,
  WALL_MODULE_SIZE,
  WALL_THICKNESS,
  FLOOR_THICKNESS,
  CEILING_THICKNESS,
} from '../core/units.js';

export const BRUSH_PRESETS = {
  box: {
    name: 'Box',
    tag: 'box',
    color: '#8a9099',
    heightMode: 'box',
  },
  wall: {
    name: 'Wall',
    tag: 'wall',
    color: '#8a9099',
    heightMode: 'wall',
  },
  floor: {
    name: 'Floor',
    tag: 'floor',
    color: '#5a6270',
    heightMode: 'floor',
  },
  ceiling: {
    name: 'Ceiling',
    tag: 'ceiling',
    color: '#6a7080',
    heightMode: 'ceiling',
  },
};

/**
 * Build a brush actor from an axis-aligned footprint on the construction plane.
 * Corners and sizes snap to the construction grid. Position is brush center.
 */
export function createBrushFromBounds({
  kind = 'box',
  min,
  max,
  gridSize,
  name,
  operation = 'add',
} = {}) {
  const brushKind = kind === 'subtract' ? 'box' : kind;
  const preset = BRUSH_PRESETS[brushKind] || BRUSH_PRESETS.box;
  const isSubtract = operation === 'subtract' || kind === 'subtract';
  const g = Math.max(1, gridSize || 25);

  let minX = snapToGrid(Math.min(min.x, max.x), g);
  let maxX = snapToGrid(Math.max(min.x, max.x), g);
  let minZ = snapToGrid(Math.min(min.z, max.z), g);
  let maxZ = snapToGrid(Math.max(min.z, max.z), g);
  const baseY = snapToGrid(min.y ?? 0, g);

  if (maxX === minX) maxX = minX + g;
  if (maxZ === minZ) maxZ = minZ + g;

  let sizeX = Math.max(g, maxX - minX);
  let sizeZ = Math.max(g, maxZ - minZ);
  let sizeY;
  let centerY;
  let centerX = (minX + maxX) / 2;
  let centerZ = (minZ + maxZ) / 2;

  if (brushKind === 'wall') {
    sizeY = WALL_MODULE_SIZE;
    // Thickness snaps to grid while preferring the standard wall thickness.
    // Grow thickness from the short-axis min face so both faces sit on grid lines
    // (centering in a wide drag lands faces between cells).
    const thickness = Math.max(g, snapToGrid(WALL_THICKNESS, g) || g);
    if (sizeX <= sizeZ) {
      sizeX = thickness;
      centerX = minX + thickness / 2;
      centerZ = minZ + sizeZ / 2;
    } else {
      sizeZ = thickness;
      centerZ = minZ + thickness / 2;
      centerX = minX + sizeX / 2;
    }
    centerY = baseY + sizeY / 2;
  } else if (brushKind === 'floor') {
    sizeY = FLOOR_THICKNESS;
    centerY = baseY + sizeY / 2;
  } else if (brushKind === 'ceiling') {
    // Same slab architecture as floors; underside sits at standard room height
    // above the construction-plane base so a wall of WALL_MODULE_SIZE meets it.
    sizeY = CEILING_THICKNESS;
    const elevation = max.y != null && Number.isFinite(max.y)
      ? snapToGrid(max.y, g)
      : baseY + WALL_MODULE_SIZE;
    centerY = elevation + sizeY / 2;
  } else {
    // General box: height defaults to one grid cell unless max.y provided
    const topY = max.y != null ? snapToGrid(max.y, g) : baseY + g;
    sizeY = Math.max(g, Math.abs(topY - baseY) || g);
    centerY = baseY + sizeY / 2;
  }

  const tags = ['structure', 'brush', preset.tag];
  if (isSubtract) tags.push('subtract');

  const actor = new Actor({
    id: createId('actor'),
    name: name || (isSubtract ? 'Subtract Box' : preset.name),
    transform: new Transform({
      position: { x: centerX, y: centerY, z: centerZ },
    }),
    tags,
    components: [
      new BrushComponent({
        id: createId('comp'),
        size: { x: sizeX, y: sizeY, z: sizeZ },
        color: isSubtract ? '#c23b4a' : preset.color,
        collidable: !isSubtract,
        operation: isSubtract ? 'subtract' : 'add',
      }),
    ],
  });

  return actor;
}

/**
 * Duplicate actors with new persistent IDs.
 * Offset is snapped to grid increments. The copy keeps the source placement
 * on the other axes, so a duplicate does not jump off the original grid alignment.
 * Remaps parentId among the set and assigns fresh prefab instanceIds so
 * copies do not alias the source instance (Phase 2F.7E).
 * Pass `world` to handle socket parents; sockets the copies need go to `onSockets`.
 */
export function duplicateActors(actors, {
  offset = { x: 25, y: 0, z: 0 },
  gridSize = 25,
  world = null,
  onSockets,
} = {}) {
  const g = Math.max(1, gridSize || 25);
  const idMap = new Map();
  for (const actor of actors) {
    idMap.set(actor.id, createId('actor'));
  }
  const instanceRemap = new Map();
  const ensureInstanceId = (oldId) => {
    if (!oldId) return null;
    if (!instanceRemap.has(oldId)) instanceRemap.set(oldId, createId('pinst'));
    return instanceRemap.get(oldId);
  };
  for (const actor of actors) {
    const p = actor.prefab;
    if (!p) continue;
    if (p.instanceId) ensureInstanceId(p.instanceId);
    if (p.ownerInstanceId) ensureInstanceId(p.ownerInstanceId);
  }
  const plan = planDuplicatedSockets(world, idMap, instanceRemap, () => createId('pinst'));
  if (plan.sockets.length) onSockets?.(plan.sockets);

  return actors.map((actor) => {
    const data = structuredClone(actor.toJSON());
    data.id = idMap.get(actor.id);
    data.name = `${actor.name} Copy`;
    // Preserve source membership explicitly (do not stamp Active layer).
    // Keep null when source has null so resolve-to-default stays consistent.
    data.authoringLayerId = actor.authoringLayerId || null;
    const socketParent = data.parentId && String(data.parentId).includes('::')
      ? data.parentId
      : null;
    if (data.parentId && idMap.has(data.parentId)) {
      data.parentId = idMap.get(data.parentId);
    }
    if (data.prefab) {
      if (data.prefab.instanceId) {
        data.prefab.instanceId = ensureInstanceId(data.prefab.instanceId);
      }
      if (data.prefab.ownerInstanceId) {
        data.prefab.ownerInstanceId = ensureInstanceId(data.prefab.ownerInstanceId);
      }
    }
    if (socketParent) {
      data.parentId = plan.remapParent(socketParent);
    } else {
      data.transform.position = {
        x: data.transform.position.x + snapToGrid(offset.x, g),
        y: data.transform.position.y + snapToGrid(offset.y, g),
        z: data.transform.position.z + snapToGrid(offset.z, g),
      };
    }
    for (const comp of data.components || []) {
      comp.id = createId('comp');
    }
    return Actor.fromJSON(data, createComponentFromJSON);
  });
}

/**
 * Resize an AABB brush by moving one face, keeping the opposite face fixed.
 * Returns { size, position } in editor units.
 */
export function resizeBrushFace({ position, size, axis, sign, delta, gridSize, minSize }) {
  const g = Math.max(1, gridSize || 25);
  const minDim = minSize ?? g;
  const nextSize = { ...size };
  const nextPos = { ...position };

  const axisKey = axis; // 'x' | 'y' | 'z'
  const snappedDelta = snapToGrid(delta, g);
  let newSize = size[axisKey] + sign * snappedDelta;

  if (newSize < minDim) {
    newSize = minDim;
  }

  const actualDelta = sign * (newSize - size[axisKey]);
  nextSize[axisKey] = newSize;
  nextPos[axisKey] = position[axisKey] + actualDelta / 2;

  return { size: nextSize, position: nextPos };
}
