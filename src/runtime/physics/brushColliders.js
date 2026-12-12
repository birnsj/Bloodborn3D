import RAPIER from '@dimforge/rapier3d-compat';
import { toMeters } from '../../core/units.js';
import { getContentWorldTransform } from '../../core/contentOffset.js';
import { getBrushRenderSolids } from '../brushGeometry.js';
import {
  brushHasMiters,
  miteredWallPointsToMetersFlat,
} from '../miteredWallGeometry.js';
import { convexBrushPointsToMetersFlat } from '../convexBrushGeometry.js';
import { isWallBrush } from '../../geometry/wallOpenings.js';
import { eulerDegreesToQuat } from './colliderHelpers.js';

/** PhysicsWorld methods: Brush and ConvexBrush colliders. */
export class BrushColliderMethods {
  _addConvexBrushCollider(actor, convex, gameWorld = null) {
    const world = gameWorld || actor.world || null;
    const worldXform = getContentWorldTransform(actor, world);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);
    const points = convexBrushPointsToMetersFlat(convex.geometry, scale);
    const colliderDesc = RAPIER.ColliderDesc.convexHull(points);
    if (!colliderDesc) {
      this.world.removeRigidBody(body);
      console.error(
        `[PhysicsWorld] ConvexBrush hull failed for actor ${actor.id} (${actor.name || 'unnamed'})`,
      );
      return;
    }
    colliderDesc.setFriction(0.9);
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }

  _addBrushColliders(actor, brush, gameWorld = null) {
    const world = gameWorld || actor.world || null;
    // Mitered wall without openings: one convex prism matching the visible mesh.
    if (
      brushHasMiters(brush)
      && !(brush.openings?.length)
      && isWallBrush(actor)
    ) {
      const worldXform = getContentWorldTransform(actor, world);
      const pos = worldXform.position;
      const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
      const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
      const desc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
        .setRotation(eulerDegreesToQuat(rot));
      const body = this.world.createRigidBody(desc);
      const points = miteredWallPointsToMetersFlat(
        brush.size,
        brush.miterStart,
        brush.miterEnd,
        scale,
      );
      const colliderDesc = RAPIER.ColliderDesc.convexHull(points);
      if (!colliderDesc) {
        this.world.removeRigidBody(body);
        return;
      }
      colliderDesc.setFriction(0.9);
      const collider = this.world.createCollider(colliderDesc, body);
      this._bodies.set(actor.id, { body, colliders: [collider], actor });
      return;
    }

    const { solids } = getBrushRenderSolids(brush, world ? { world, actor } : null);
    if (!solids.length) return;

    const worldXform = getContentWorldTransform(actor, world);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);
    const colliders = [];

    for (const solid of solids) {
      const hx = Math.max(0.01, toMeters(solid.size.x) * 0.5 * Math.abs(scale.x || 1));
      const hy = Math.max(0.01, toMeters(solid.size.y) * 0.5 * Math.abs(scale.y || 1));
      const hz = Math.max(0.01, toMeters(solid.size.z) * 0.5 * Math.abs(scale.z || 1));
      const colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(
          toMeters(solid.center.x * (scale.x || 1)),
          toMeters(solid.center.y * (scale.y || 1)),
          toMeters(solid.center.z * (scale.z || 1)),
        );
      colliders.push(this.world.createCollider(colliderDesc, body));
    }

    this._bodies.set(actor.id, { body, colliders, actor });
  }
}
