import { RAPIER } from './rapierModule.js';
import { toMeters } from '../../core/units.js';

const PAWN_COLLISION_GROUPS = ((0x0002 & 0xffff) << 16) | ((0x0001 | 0x0002) & 0xffff);

export const PLAYER_PAWN_ID = 'player';

function emptyVelocity() {
  return { x: 0, y: 0, z: 0 };
}

/** PhysicsWorld methods: player capsule body, extra pawn bodies, velocity, grounding and ray casts. */
export class PlayerPhysicsMethods {
  /**
   * Create a dynamic character body with one or more collision shapes.
   * eyeHeight / radius are editor-unit fallbacks when `shapes` is empty.
   * `shapes` are normalized hierarchy collision nodes (editor units).
   */
  spawnPlayer(options = {}) {
    return this.spawnPawn({ ...options, id: PLAYER_PAWN_ID });
  }

  /**
   * Independent capsule body for one pawn. `id` is `player` for the possessed Player.
   * Extra pawns keep their own body; controllers still read `physics.playerBody`
   * through `bindPawnPhysics`.
   */
  spawnPawn({ id, position, eyeHeight = 160, radius = 30, shapes = null } = {}) {
    if (!this.world || !id || !position) return null;
    this.removePawn(id);

    const list = Array.isArray(shapes) && shapes.length > 0
      ? shapes
      : [{
        shape: 'capsule',
        height: eyeHeight,
        radius,
        width: radius * 2,
        depth: radius * 2,
        position: { x: 0, y: 0, z: 0 },
      }];

    const primary = list.find((s) => s.shape === 'capsule') || list[0];
    const heightEu = Number(primary.height) || eyeHeight;
    const radiusEu = Number(primary.radius) || radius;
    const heightMeters = toMeters(
      primary.shape === 'sphere' ? radiusEu * 2 : heightEu,
    );
    const radiusMeters = toMeters(
      primary.shape === 'box'
        ? Math.max(primary.width || 60, primary.depth || 60) * 0.5
        : radiusEu,
    );
    const halfHeight = primary.shape === 'capsule'
      ? Math.max(0.05, (heightMeters - radiusMeters * 2) * 0.5)
      : Math.max(0.01, heightMeters * 0.5);
    const capsule = {
      halfHeight,
      radius: radiusMeters,
      height: heightMeters,
    };

    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(
        toMeters(position.x),
        toMeters(position.y) + heightMeters * 0.5,
        toMeters(position.z),
      )
      .lockRotations()
      .setLinearDamping(4)
      .setCcdEnabled(true);

    const body = this.world.createRigidBody(desc);
    const colliders = [];
    let collider = null;

    for (const shape of list) {
      const colliderDesc = this._playerShapeColliderDesc(shape);
      if (!colliderDesc) continue;
      colliderDesc.setFriction(0.8).setRestitution(0).setCollisionGroups(PAWN_COLLISION_GROUPS);
      const created = this.world.createCollider(colliderDesc, body);
      colliders.push(created);
      if (!collider) collider = created;
    }

    if (!collider) {
      const fallback = RAPIER.ColliderDesc.capsule(halfHeight, radiusMeters)
        .setFriction(0.8)
        .setRestitution(0)
        .setCollisionGroups(PAWN_COLLISION_GROUPS);
      collider = this.world.createCollider(fallback, body);
      colliders.push(collider);
    }

    const record = {
      id: String(id),
      body,
      colliders,
      collider,
      capsule,
      renderVelocity: emptyVelocity(),
    };
    if (!this._pawns) this._pawns = new Map();
    this._pawns.set(record.id, record);
    if (record.id === PLAYER_PAWN_ID) this._syncPlayerPawnFields(record);
    this._capturePawnRenderVelocity(record);
    return body;
  }

  /** Drop one extra pawn body. The possessed Player uses `player` and is cleared with the world. */
  removePawn(id) {
    if (!id || !this._pawns) return;
    const key = String(id);
    const record = this._pawns.get(key);
    if (!record) return;
    if (this.world && record.body) {
      try { this.world.removeRigidBody(record.body); } catch { /* already gone */ }
    }
    this._pawns.delete(key);
    if (key === PLAYER_PAWN_ID) this._syncPlayerPawnFields(null);
  }

  getPawn(id) {
    return this._pawns?.get(String(id || '')) || null;
  }

  getPawnBody(id) {
    return this.getPawn(id)?.body || null;
  }

  getPawnCollider(id) {
    return this.getPawn(id)?.collider || null;
  }

  getPawnColliders(id) {
    return this.getPawn(id)?.colliders || [];
  }

  isPawnCollider(collider) {
    if (!collider || !this._pawns) return false;
    const handle = collider.handle;
    for (const record of this._pawns.values()) {
      for (const other of record.colliders || []) {
        if (other === collider || other?.handle === handle) return true;
      }
    }
    return false;
  }

  _syncPlayerPawnFields(record) {
    this.playerBody = record?.body || null;
    this.playerCollider = record?.collider || null;
    this.playerColliders = record?.colliders ? [...record.colliders] : [];
    this._playerCapsule = record?.capsule || null;
    this._playerRenderVelocity = record?.renderVelocity
      ? { ...record.renderVelocity }
      : emptyVelocity();
  }

  /** @param {object} shape collision node (editor units) */
  _playerShapeColliderDesc(shape) {
    const type = String(shape?.shape || 'capsule');
    const ox = toMeters(shape?.position?.x || 0);
    const oy = toMeters(shape?.position?.y || 0);
    const oz = toMeters(shape?.position?.z || 0);

    let desc = null;
    if (type === 'sphere') {
      const r = Math.max(0.02, toMeters(shape.radius ?? 30));
      desc = RAPIER.ColliderDesc.ball(r);
    } else if (type === 'box') {
      const hx = Math.max(0.02, toMeters(shape.width ?? 60) * 0.5);
      const hy = Math.max(0.02, toMeters(shape.height ?? 160) * 0.5);
      const hz = Math.max(0.02, toMeters(shape.depth ?? 60) * 0.5);
      desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
    } else if (type === 'cylinder') {
      const halfH = Math.max(0.02, toMeters(shape.height ?? 160) * 0.5);
      const r = Math.max(0.02, toMeters(shape.radius ?? 30));
      desc = RAPIER.ColliderDesc.cylinder(halfH, r);
    } else {
      const heightMeters = Math.max(0.05, toMeters(shape.height ?? 160));
      const radiusMeters = Math.max(0.02, toMeters(shape.radius ?? 30));
      const halfH = Math.max(0.05, (heightMeters - radiusMeters * 2) * 0.5);
      desc = RAPIER.ColliderDesc.capsule(halfH, radiusMeters);
    }
    if (desc && (ox || oy || oz)) {
      desc.setTranslation(ox, oy, oz);
    }
    return desc;
  }

  setPlayerVelocity(vx, vy, vz) {
    this.setPawnVelocity(PLAYER_PAWN_ID, vx, vy, vz);
  }

  setPawnVelocity(id, vx, vy, vz) {
    const body = this.getPawnBody(id);
    if (!body) return;
    body.setLinvel({ x: vx, y: vy, z: vz }, true);
  }

  /**
   * Player capsule center in meters for camera / visuals.
   * Extrapolates by leftover fixed-step accumulator so render rate can exceed
   * PHYSICS_FIXED_HZ without movement looking like half the look FPS.
   * Uses the velocity from the last solved step: locomotion writes wish
   * velocity before the step, and a wall contact cancels the blocked axis.
   * Extrapolating that wish velocity pushes the camera into the wall on
   * frames that do not run a physics step, then the next step snaps it back.
   */
  getPlayerPositionMeters() {
    return this.getPawnPositionMeters(PLAYER_PAWN_ID);
  }

  getPawnPositionMeters(id) {
    const record = this.getPawn(id);
    if (!record?.body) return null;
    const t = record.body.translation();
    const alpha = this._accumulator;
    if (!(alpha > 1e-6) || !Number.isFinite(alpha)) {
      return { x: t.x, y: t.y, z: t.z };
    }
    const v = record.renderVelocity || record.body.linvel();
    return {
      x: t.x + v.x * alpha,
      y: t.y + v.y * alpha,
      z: t.z + v.z * alpha,
    };
  }

  /**
   * True when a short downward ray from the capsule finds support.
   * Excludes the pawn collider. Used for jump + stair-assist gating.
   */
  isPlayerGrounded(maxGap = 0.14) {
    return this.isPawnGrounded(PLAYER_PAWN_ID, maxGap);
  }

  isPawnGrounded(id, maxGap = 0.14) {
    const record = this.getPawn(id);
    if (!this.world || !record?.body || !record.collider || !record.capsule) {
      return false;
    }
    const t = record.body.translation();
    const feetY = t.y - record.capsule.height * 0.5;
    const origin = { x: t.x, y: feetY + 0.05, z: t.z };
    const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(
      ray,
      maxGap + 0.05,
      true,
      undefined,
      undefined,
      record.collider,
      record.body,
      (collider) => !this.isDroppedWeaponCollider?.(collider),
    );
    return Boolean(hit);
  }

  /**
   * Distance (meters) to the first solid collider along a ray, ignoring pawn bodies
   * and trigger sensors. Used by the third-person boom so it only collides with what Play
   * actually collides with (not gizmos, helpers, or invisible/decorative meshes).
   */
  castRayDistance(origin, dir, maxDistance) {
    if (!this.world || !(maxDistance > 0)) return null;
    const ray = new RAPIER.Ray(
      { x: origin.x, y: origin.y, z: origin.z },
      { x: dir.x, y: dir.y, z: dir.z },
    );
    const hit = this.world.castRay(
      ray,
      maxDistance,
      true,
      RAPIER.QueryFilterFlags?.EXCLUDE_SENSORS,
      undefined,
      this.playerCollider || undefined,
      this.playerBody || undefined,
      (collider) => !this.isPawnCollider(collider) && !this.isDroppedWeaponCollider?.(collider),
    );
    return hit ? hit.timeOfImpact : null;
  }

  _capturePawnRenderVelocity(record) {
    if (!record?.body) {
      if (record) record.renderVelocity = emptyVelocity();
      return;
    }
    const v = record.body.linvel();
    record.renderVelocity = { x: v.x, y: v.y, z: v.z };
    if (record.id === PLAYER_PAWN_ID) {
      this._playerRenderVelocity = { ...record.renderVelocity };
    }
  }

  _captureAllPawnRenderVelocities() {
    if (!this._pawns?.size) {
      this._playerRenderVelocity = emptyVelocity();
      return;
    }
    for (const record of this._pawns.values()) {
      this._capturePawnRenderVelocity(record);
    }
  }
}
