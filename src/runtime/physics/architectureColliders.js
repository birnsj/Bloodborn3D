import RAPIER from '@dimforge/rapier3d-compat';
import { toMeters } from '../../core/units.js';
import { getWorldTransform } from '../../core/hierarchy.js';
import {
  getContentWorldTransform,
  contentOffsetToMeters,
} from '../../core/contentOffset.js';
import { getRampSlopeCollider } from '../rampGeometry.js';
import {
  getStairSteps,
  wedgeVerticesToMetersFlat,
} from '../stairGeometry.js';
import {
  columnPointsToMetersFlat,
  getColumnColliderPoints,
  getColumnCylinderCollider,
} from '../columnGeometry.js';
import { getArchColliderSolids } from '../archGeometry.js';
import { getCurvedWallColliderSolids } from '../curvedWallGeometry.js';
import { eulerDegreesToQuat } from './colliderHelpers.js';

/** PhysicsWorld methods: Stair, Ramp, Column, Arch and CurvedWall colliders plus the shared box collider. */
export class ArchitectureColliderMethods {
  /**
   * Straight stairs: cuboid per step.
   * Curved / spiral: convex hull per annular wedge (matches visible shape).
   */
  _addStairColliders(actor, stair) {
    const steps = getStairSteps(stair);
    if (!steps.length) return;
    const world = actor.world || null;
    const worldXform = getContentWorldTransform(actor, world);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);
    const colliders = [];
    for (const step of steps) {
      let colliderDesc = null;
      if (step.kind === 'wedge' && step.vertices?.length) {
        const points = wedgeVerticesToMetersFlat(step.vertices, scale);
        colliderDesc = RAPIER.ColliderDesc.convexHull(points);
      } else if (step.size && step.center) {
        const hx = Math.max(0.01, toMeters(step.size.x) * 0.5 * Math.abs(scale.x || 1));
        const hy = Math.max(0.01, toMeters(step.size.y) * 0.5 * Math.abs(scale.y || 1));
        const hz = Math.max(0.01, toMeters(step.size.z) * 0.5 * Math.abs(scale.z || 1));
        colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
          .setTranslation(
            toMeters(step.center.x * (scale.x || 1)),
            toMeters(step.center.y * (scale.y || 1)),
            toMeters(step.center.z * (scale.z || 1)),
          );
      }
      if (!colliderDesc) continue;
      colliderDesc.setFriction(0.9);
      colliders.push(this.world.createCollider(colliderDesc, body));
    }
    if (colliders.length) {
      this._bodies.set(actor.id, { body, colliders, actor });
    } else {
      this.world.removeRigidBody(body);
    }
  }

  /**
   * Sloped board collider — rotated cuboid along the ramp hypotenuse (not AABB).
   */
  _addRampCollider(actor, ramp) {
    const world = actor.world || null;
    const worldXform = getContentWorldTransform(actor, world);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const slope = getRampSlopeCollider(ramp);

    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);

    const hx = Math.max(0.01, toMeters(slope.halfSize.x) * Math.abs(scale.x || 1));
    const hy = Math.max(0.01, toMeters(slope.halfSize.y) * Math.abs(scale.y || 1));
    const hz = Math.max(0.01, toMeters(slope.halfSize.z) * Math.abs(scale.z || 1));
    const colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(
        toMeters(slope.localPosition.x * (scale.x || 1)),
        toMeters(slope.localPosition.y * (scale.y || 1)),
        toMeters(slope.localPosition.z * (scale.z || 1)),
      )
      .setRotation(eulerDegreesToQuat(slope.localRotation));
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }

  _addColumnCollider(actor, column) {
    const world = actor.world || null;
    const worldXform = getContentWorldTransform(actor, world);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);

    const cyl = getColumnCylinderCollider(column);
    let colliderDesc = null;
    if (cyl && column.shape === 'round') {
      const sx = Math.abs(scale.x || 1);
      const sy = Math.abs(scale.y || 1);
      const sz = Math.abs(scale.z || 1);
      const radial = Math.max(sx, sz);
      colliderDesc = RAPIER.ColliderDesc.cylinder(
        Math.max(0.01, toMeters(cyl.halfHeight) * sy),
        Math.max(0.01, toMeters(cyl.radius) * radial),
      ).setTranslation(
        toMeters(cyl.localPosition.x * (scale.x || 1)),
        toMeters(cyl.localPosition.y * (scale.y || 1)),
        toMeters(cyl.localPosition.z * (scale.z || 1)),
      );
    } else {
      const points = columnPointsToMetersFlat(getColumnColliderPoints(column), scale);
      colliderDesc = RAPIER.ColliderDesc.convexHull(points);
    }
    if (!colliderDesc) {
      this.world.removeRigidBody(body);
      return;
    }
    colliderDesc.setFriction(0.9);
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }

  _addArchColliders(actor, arch) {
    const solids = getArchColliderSolids(arch);
    if (!solids.length) return;
    const world = actor.world || null;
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
      colliderDesc.setFriction(0.9);
      colliders.push(this.world.createCollider(colliderDesc, body));
    }
    if (colliders.length) {
      this._bodies.set(actor.id, { body, colliders, actor });
    } else {
      this.world.removeRigidBody(body);
    }
  }

  _addCurvedWallColliders(actor, curvedWall) {
    const solids = getCurvedWallColliderSolids(curvedWall);
    if (!solids.length) return;
    const world = actor.world || null;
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
        )
        .setRotation(eulerDegreesToQuat(solid.localRotation || { x: 0, y: 0, z: 0 }));
      colliderDesc.setFriction(0.9);
      colliders.push(this.world.createCollider(colliderDesc, body));
    }
    if (colliders.length) {
      this._bodies.set(actor.id, { body, colliders, actor });
    } else {
      this.world.removeRigidBody(body);
    }
  }

  /**
   * @param {{ x: number, y: number, z: number }} halfMeters local half-extents before actor scale
   * @param {{ x: number, y: number, z: number }} [localCenterMeters] mesh-local AABB center offset
   */
  _addBoxCollider(actor, halfMeters, localCenterMeters = null) {
    // Body at actor pivot; contentOffset is folded into the local collider center.
    const worldXform = getWorldTransform(actor, actor.world || null);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);
    const sx = scale.x || 1;
    const sy = scale.y || 1;
    const sz = scale.z || 1;
    const content = contentOffsetToMeters(actor?.contentOffset);
    const cx = (localCenterMeters?.x || 0) + content.x;
    const cy = (localCenterMeters?.y || 0) + content.y;
    const cz = (localCenterMeters?.z || 0) + content.z;
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      Math.max(0.01, halfMeters.x * Math.abs(sx)),
      Math.max(0.01, halfMeters.y * Math.abs(sy)),
      Math.max(0.01, halfMeters.z * Math.abs(sz)),
    );
    if (cx || cy || cz) {
      colliderDesc.setTranslation(cx * sx, cy * sy, cz * sz);
    }
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }
}
