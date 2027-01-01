/**
 * PhysicsWorld methods: name the collider, actor, point, and normal of Play hits.
 */
import { RAPIER } from './rapierModule.js';

function vec3(v) {
  return {
    x: Number(v?.x) || 0,
    y: Number(v?.y) || 0,
    z: Number(v?.z) || 0,
  };
}

function hitPointOnRay(origin, dir, toi) {
  return {
    x: origin.x + dir.x * toi,
    y: origin.y + dir.y * toi,
    z: origin.z + dir.z * toi,
  };
}

function outwardNormal(normal, fromPoint, towardPoint) {
  const n = vec3(normal);
  const dx = (towardPoint?.x || 0) - (fromPoint?.x || 0);
  const dy = (towardPoint?.y || 0) - (fromPoint?.y || 0);
  const dz = (towardPoint?.z || 0) - (fromPoint?.z || 0);
  if (n.x * dx + n.y * dy + n.z * dz < 0) {
    return { x: -n.x, y: -n.y, z: -n.z };
  }
  return n;
}

/** PhysicsWorld methods mixed in from PhysicsWorld.js. */
export class PlayHitQueryMethods {
  /** Actor stored for a Play collider, or null for the player / unknown bodies. */
  actorForCollider(collider) {
    if (!collider) return null;
    const handle = collider.handle;
    for (const entry of this._bodies.values()) {
      const colliders = entry?.colliders;
      if (!Array.isArray(colliders)) continue;
      for (const other of colliders) {
        if (other === collider || other?.handle === handle) return entry.actor || null;
      }
    }
    return null;
  }

  /**
   * Downward support hit under the player capsule.
   * Same probe as isPlayerGrounded, plus collider, point, and surface normal.
   */
  getPlayerGroundHit(maxGap = 0.14) {
    if (!this.world || !this.playerBody || !this.playerCollider || !this._playerCapsule) {
      return null;
    }
    const t = this.playerBody.translation();
    const feetY = t.y - this._playerCapsule.height * 0.5;
    const origin = { x: t.x, y: feetY + 0.05, z: t.z };
    const dir = { x: 0, y: -1, z: 0 };
    const ray = new RAPIER.Ray(origin, dir);
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxGap + 0.05,
      true,
      undefined,
      undefined,
      this.playerCollider,
      this.playerBody,
      (collider) => !this.isDroppedWeaponCollider?.(collider),
    );
    if (!hit?.collider) return null;
    const point = hitPointOnRay(origin, dir, hit.timeOfImpact);
    return {
      collider: hit.collider,
      actor: this.actorForCollider(hit.collider),
      point,
      normal: outwardNormal(hit.normal, point, t),
    };
  }

  /**
   * First solid Play collider along a meter-space ray, ignoring the player.
   * Used by the Play shot so a bullet can hit walls and props.
   */
  castPlayRay(origin, dir, maxDistance = 200) {
    if (!this.world || !(maxDistance > 0)) return null;
    const ox = Number(origin?.x);
    const oy = Number(origin?.y);
    const oz = Number(origin?.z);
    const dx = Number(dir?.x);
    const dy = Number(dir?.y);
    const dz = Number(dir?.z);
    if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return null;
    const len = Math.hypot(dx, dy, dz);
    if (!(len > 1e-8)) return null;
    const nd = { x: dx / len, y: dy / len, z: dz / len };
    const ray = new RAPIER.Ray({ x: ox, y: oy, z: oz }, nd);
    const hit = this.world.castRayAndGetNormal(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags?.EXCLUDE_SENSORS,
      undefined,
      this.playerCollider || undefined,
      this.playerBody || undefined,
      (collider) => !this.isPawnCollider?.(collider) && !this.isDroppedWeaponCollider?.(collider),
    );
    if (!hit?.collider) return null;
    const point = hitPointOnRay({ x: ox, y: oy, z: oz }, nd, hit.timeOfImpact);
    return {
      collider: hit.collider,
      actor: this.actorForCollider(hit.collider),
      point,
      normal: outwardNormal(hit.normal, point, { x: ox, y: oy, z: oz }),
      distance: hit.timeOfImpact,
    };
  }

  /**
   * Current player-capsule contacts with other colliders.
   * @returns {Array<{ collider: object, actor: object|null, point: object, normal: object }>}
   */
  getPlayerContacts() {
    if (!this.world || !this.playerBody || !this.playerColliders?.length) return [];
    const playerHandles = new Set(this.playerColliders.map((c) => c.handle));
    const playerPos = this.playerBody.translation();
    const out = [];
    for (const playerCol of this.playerColliders) {
      this.world.contactPairsWith(playerCol, (other) => {
        if (!other || playerHandles.has(other.handle)) return;
        this.world.contactPair(playerCol, other, (manifold, flipped) => {
          const contacts = manifold.numSolverContacts?.() || manifold.numContacts?.() || 0;
          if (!(contacts > 0)) return;
          let rawNormal = manifold.normal();
          if (flipped) rawNormal = { x: -rawNormal.x, y: -rawNormal.y, z: -rawNormal.z };
          const solver = manifold.numSolverContacts?.() > 0
            ? manifold.solverContactPoint(0)
            : null;
          const point = solver
            ? vec3(solver)
            : vec3(other.translation?.() || playerPos);
          out.push({
            collider: other,
            actor: this.actorForCollider(other),
            point,
            // Surface normal points out of the hit collider toward the player.
            normal: outwardNormal(rawNormal, point, playerPos),
          });
        });
      });
    }
    return out;
  }
}
