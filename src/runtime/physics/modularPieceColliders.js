import { RAPIER } from './rapierModule.js';
import { toMeters } from '../../core/units.js';
import { getContentWorldTransform } from '../../core/contentOffset.js';
import { buildModularPiece } from '../../geometry/modularPiece/meshBuilder.js';
import { eulerDegreesToQuat } from './colliderHelpers.js';

/** PhysicsWorld methods: one fixed body with a convex hull per collision part. */
export class ModularPieceColliderMethods {
  _addModularPieceCollider(actor, comp) {
    const { collisionParts } = buildModularPiece(comp.shape, comp.params);
    if (!collisionParts.length) return;
    const worldXform = getContentWorldTransform(actor, actor.world || null);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
        .setRotation(eulerDegreesToQuat(rot)),
    );

    const colliders = [];
    for (const part of collisionParts) {
      const points = new Float32Array(part.length * 3);
      part.forEach(([x, y, z], i) => {
        points[i * 3] = toMeters(x * (scale.x || 1));
        points[i * 3 + 1] = toMeters(y * (scale.y || 1));
        points[i * 3 + 2] = toMeters(z * (scale.z || 1));
      });
      const desc = RAPIER.ColliderDesc.convexHull(points);
      if (!desc) continue;
      desc.setFriction(0.9);
      colliders.push(this.world.createCollider(desc, body));
    }

    if (colliders.length) this._bodies.set(actor.id, { body, colliders, actor });
    else this.world.removeRigidBody(body);
  }
}
