import { RAPIER } from './rapierModule.js';
import { toMeters } from '../../core/units.js';

/** PhysicsWorld methods: player capsule body, velocity, grounding and ray casts. */
export class PlayerPhysicsMethods {
  /**
   * Create a dynamic character body with one or more collision shapes.
   * eyeHeight / radius are editor-unit fallbacks when `shapes` is empty.
   * `shapes` are normalized hierarchy collision nodes (editor units).
   */
  spawnPlayer({ position, eyeHeight = 160, radius = 30, shapes = null } = {}) {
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
    // Capsule half-height is distance from sphere centers; total ~ height.
    const halfHeight = primary.shape === 'capsule'
      ? Math.max(0.05, (heightMeters - radiusMeters * 2) * 0.5)
      : Math.max(0.01, heightMeters * 0.5);
    this._playerCapsule = {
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

    this.playerBody = this.world.createRigidBody(desc);
    this.playerColliders = [];
    this.playerCollider = null;

    for (const shape of list) {
      const colliderDesc = this._playerShapeColliderDesc(shape);
      if (!colliderDesc) continue;
      colliderDesc.setFriction(0.8).setRestitution(0);
      const collider = this.world.createCollider(colliderDesc, this.playerBody);
      this.playerColliders.push(collider);
      if (!this.playerCollider) this.playerCollider = collider;
    }

    if (!this.playerCollider) {
      const fallback = RAPIER.ColliderDesc.capsule(halfHeight, radiusMeters)
        .setFriction(0.8)
        .setRestitution(0);
      this.playerCollider = this.world.createCollider(fallback, this.playerBody);
      this.playerColliders = [this.playerCollider];
    }
    this._capturePlayerRenderVelocity();
    return this.playerBody;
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
    if (!this.playerBody) return;
    this.playerBody.setLinvel({ x: vx, y: vy, z: vz }, true);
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
    if (!this.playerBody) return null;
    const t = this.playerBody.translation();
    const alpha = this._accumulator;
    if (!(alpha > 1e-6) || !Number.isFinite(alpha)) {
      return { x: t.x, y: t.y, z: t.z };
    }
    const v = this._playerRenderVelocity || this.playerBody.linvel();
    return {
      x: t.x + v.x * alpha,
      y: t.y + v.y * alpha,
      z: t.z + v.z * alpha,
    };
  }

  /**
   * True when a short downward ray from the capsule finds support.
   * Excludes the player collider. Used for jump + stair-assist gating.
   */
  isPlayerGrounded(maxGap = 0.14) {
    if (!this.world || !this.playerBody || !this.playerCollider || !this._playerCapsule) {
      return false;
    }
    const t = this.playerBody.translation();
    // Body translation is mid-height; feet sit at −height/2.
    const feetY = t.y - this._playerCapsule.height * 0.5;
    const origin = { x: t.x, y: feetY + 0.05, z: t.z };
    const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(
      ray,
      maxGap + 0.05,
      true,
      undefined,
      undefined,
      this.playerCollider,
      this.playerBody,
    );
    return Boolean(hit);
  }

  /**
   * Distance (meters) to the first solid collider along a ray, ignoring the player body and
   * trigger sensors. Used by the third-person boom so it only collides with what Play
   * actually collides with (not gizmos, helpers, or invisible/decorative meshes).
   * @param {{x:number,y:number,z:number}} origin meters
   * @param {{x:number,y:number,z:number}} dir normalized
   * @param {number} maxDistance meters
   * @returns {number|null}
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
    );
    return hit ? hit.timeOfImpact : null;
  }
}
