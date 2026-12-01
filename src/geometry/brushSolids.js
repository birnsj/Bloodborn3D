/**
 * Brush solid decomposition: openings + world subtraction (editor units). Engine-neutral.
 * Three.js geometry for these solids lives in runtime/brushGeometry.js.
 */

import { buildWallOpeningSolids, validateOpenings } from '../runtime/wallOpenings.js';
import {
  applyWorldSubtraction,
  formatSubtractComplexityMessage,
  getMaxSubtractSolids,
  isSubtractBrush,
} from '../runtime/brushBoolean.js';

/**
 * Build base solids before world subtraction (openings applied).
 */
export function getBrushBaseSolids(brush) {
  const openings = brush?.openings || [];
  if (!openings.length) {
    return {
      hasOpenings: false,
      solids: [{
        center: { x: 0, y: 0, z: 0 },
        size: { ...brush.size },
        role: 'solid',
      }],
    };
  }
  const { openings: valid } = validateOpenings(brush.size, openings);
  if (!valid.length) {
    return {
      hasOpenings: false,
      solids: [{
        center: { x: 0, y: 0, z: 0 },
        size: { ...brush.size },
        role: 'solid',
      }],
    };
  }
  const solids = buildWallOpeningSolids(brush.size, valid);
  if (!solids.length) {
    return {
      hasOpenings: false,
      solids: [{
        center: { x: 0, y: 0, z: 0 },
        size: { ...brush.size },
        role: 'solid',
      }],
    };
  }
  return {
    hasOpenings: true,
    solids,
  };
}

/**
 * Build render/physics solids for a brush.
 * @param {object} brush
 * @param {{ world?: object, actor?: object, maxSolids?: number }|null} [context]
 *   When world+actor are provided, subtractive brushes carve this additive brush.
 * @returns {{ solids: Array<{ center, size, role }>, hasOpenings: boolean, warnings?: array, exceeded?: boolean, ok?: boolean }}
 */
export function getBrushRenderSolids(brush, context = null) {
  // Subtractive volumes are never solid themselves.
  if (isSubtractBrush(brush)) {
    return { hasOpenings: false, solids: [], isSubtract: true };
  }

  const base = getBrushBaseSolids(brush);
  if (!context?.world || !context?.actor) {
    return base;
  }

  const carved = applyWorldSubtraction(base.solids, context.actor, context.world, {
    maxSolids: context.maxSolids ?? getMaxSubtractSolids(),
  });
  return {
    hasOpenings: base.hasOpenings || carved.solids.length !== base.solids.length,
    solids: carved.solids,
    warnings: carved.warnings,
    exceeded: carved.exceeded,
    ok: carved.ok,
    solidCount: carved.solidCount,
    maxSolids: carved.maxSolids,
    truncated: false,
  };
}

/**
 * Atomically validate that every additive brush stays within the solid limit.
 * @returns {{ ok: true } | { ok: false, actorId, actorName, solidCount, maxSolids, message }}
 */
export function validateWorldSubtractComplexity(world, {
  maxSolids = getMaxSubtractSolids(),
} = {}) {
  if (!world?.actors) return { ok: true, maxSolids };

  for (const actor of world.actors) {
    const brush = actor.getComponent?.('Brush');
    if (!brush || brush.enabled === false || isSubtractBrush(brush)) continue;
    const base = getBrushBaseSolids(brush);
    const carved = applyWorldSubtraction(base.solids, actor, world, { maxSolids });
    if (carved.exceeded) {
      return {
        ok: false,
        actorId: actor.id,
        actorName: actor.name || actor.id,
        solidCount: carved.solidCount,
        maxSolids: carved.maxSolids,
        offendingCutterId: carved.offendingCutterId || null,
        message: formatSubtractComplexityMessage({
          actorName: actor.name || actor.id,
          solidCount: carved.solidCount,
          maxSolids: carved.maxSolids,
        }),
      };
    }
  }
  return { ok: true, maxSolids };
}
