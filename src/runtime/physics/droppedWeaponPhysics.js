/**
 * Play-world bodies for weapons dropped on Enemy death.
 * They collide with level geometry only: not pawn capsules, and not Play hitscan.
 */
import { RAPIER } from './rapierModule.js';

const DROPPED_WEAPON_GROUP = 0x0004;
const WORLD_GROUP = 0x0001;

function packCollisionGroups(membership, filter) {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export const DROPPED_WEAPON_COLLISION_GROUPS = packCollisionGroups(
  DROPPED_WEAPON_GROUP,
  WORLD_GROUP,
);

export class DroppedWeaponPhysicsMethods {
  spawnDroppedWeapon({
    id,
    position,
    rotation,
    halfExtents,
    mass = 1,
  } = {}) {
    if (!this.world || !id || !position) return null;
    this.removeDroppedWeapon(id);
    const hx = Math.max(0.02, Number(halfExtents?.x) || 0.04);
    const hy = Math.max(0.02, Number(halfExtents?.y) || 0.04);
    const hz = Math.max(0.04, Number(halfExtents?.z) || 0.08);
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(Number(position.x) || 0, Number(position.y) || 0, Number(position.z) || 0)
      .setLinvel(0, 0, 0)
      .setAngvel({ x: 0, y: 0, z: 0 })
      .setLinearDamping(0.4)
      .setAngularDamping(0.6)
      .setCcdEnabled(true);
    if (rotation) {
      desc.setRotation({
        x: Number(rotation.x) || 0,
        y: Number(rotation.y) || 0,
        z: Number(rotation.z) || 0,
        w: Number.isFinite(Number(rotation.w)) ? Number(rotation.w) : 1,
      });
    }
    const body = this.world.createRigidBody(desc);
    const collider = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setMass(Math.max(0.2, Number(mass) || 1))
        .setFriction(0.8)
        .setRestitution(0.05)
        .setCollisionGroups(DROPPED_WEAPON_COLLISION_GROUPS),
      body,
    );
    if (!this._droppedWeapons) this._droppedWeapons = new Map();
    this._droppedWeapons.set(String(id), { id: String(id), body, collider });
    return body;
  }

  removeDroppedWeapon(id) {
    if (!id || !this._droppedWeapons) return;
    const record = this._droppedWeapons.get(String(id));
    if (!record) return;
    if (this.world && record.body) {
      try { this.world.removeRigidBody(record.body); } catch { /* already gone */ }
    }
    this._droppedWeapons.delete(String(id));
  }

  getDroppedWeaponBody(id) {
    return this._droppedWeapons?.get(String(id || ''))?.body || null;
  }

  isDroppedWeaponCollider(collider) {
    if (!collider || !this._droppedWeapons) return false;
    const handle = collider.handle;
    for (const record of this._droppedWeapons.values()) {
      if (record.collider === collider || record.collider?.handle === handle) return true;
    }
    return false;
  }

  _clearDroppedWeapons() {
    if (this.world && this._droppedWeapons) {
      for (const record of this._droppedWeapons.values()) {
        if (record?.body) {
          try { this.world.removeRigidBody(record.body); } catch { /* already gone */ }
        }
      }
    }
    this._droppedWeapons = new Map();
  }
}
