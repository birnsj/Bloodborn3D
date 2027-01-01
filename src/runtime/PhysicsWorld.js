import { RAPIER, loadRapier } from './physics/rapierModule.js';
import { loadGltfScene } from './meshLoader.js';
import { normalizeStaticMeshFields } from '../components/StaticMeshComponent.js';
import { assetUrl } from './materialFactory.js';
import { installMethods } from './sceneView/installMethods.js';
import { StaticMeshColliderMethods } from './physics/staticMeshColliders.js';
import { BrushColliderMethods } from './physics/brushColliders.js';
import { ArchitectureColliderMethods } from './physics/architectureColliders.js';
import { ModularPieceColliderMethods } from './physics/modularPieceColliders.js';
import { PlayerPhysicsMethods } from './physics/playerPhysics.js';
import { PlayHitQueryMethods } from './physics/playHitQueries.js';
import { DroppedWeaponPhysicsMethods } from './physics/droppedWeaponPhysics.js';
import { snapshotStaticCollidersFromBodies } from './physics/staticColliderSnapshot.js';
export { halfExtentsFromMeshBounds } from './physics/colliderHelpers.js';

/** Fixed physics rate (Hz). Decoupled from render frame rate (Phase 2F.7F). */
export const PHYSICS_FIXED_HZ = 60;
export const PHYSICS_FIXED_DT = 1 / PHYSICS_FIXED_HZ;
/** Max catch-up substeps per frame to avoid spiral-of-death stalls. */
export const PHYSICS_MAX_SUBSTEPS = 5;

/** Loads the Rapier chunk + WASM once (retries after a failed download). Resolves when physics is usable. */
export function ensureRapier() {
  return loadRapier();
}

/**
 * Rapier adapter. All authored sizes/positions convert editor units -> meters.
 */
export class PhysicsWorld {
  constructor() {
    this.world = null;
    this._bodies = new Map();
    this.playerBody = null;
    this.playerCollider = null;
    this.playerColliders = [];
    this._pawns = new Map();
    /** Optional asset resolver for StaticMesh bounds (`getMeshBoundsMeters`). */
    this.assetResolver = null;
    this._accumulator = 0;
    this.fixedDt = PHYSICS_FIXED_DT;
    this.maxSubsteps = PHYSICS_MAX_SUBSTEPS;
    // Velocity after the last solved physics step. Render extrapolation must
    // use this, not the wish velocity locomotion writes before the next step.
    this._playerRenderVelocity = { x: 0, y: 0, z: 0 };
  }

  setAssetResolver(resolver) {
    this.assetResolver = resolver || null;
  }

  async init() {
    await ensureRapier();
    // Release any previous WASM world before replacing it; dropping the
    // reference alone leaks its native memory on every Play.
    this.dispose();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = this.fixedDt;
    this.resetAccumulator();
    return this;
  }

  clear() {
    if (!this.world) return;
    for (const entry of this._bodies.values()) {
      this.world.removeRigidBody(entry.body);
    }
    this._bodies.clear();
    this._clearPawnBodies();
    this._clearDroppedWeapons?.();
  }

  _clearPawnBodies() {
    if (this.world && this._pawns) {
      for (const record of this._pawns.values()) {
        if (record?.body) {
          try { this.world.removeRigidBody(record.body); } catch { /* already gone */ }
        }
      }
    }
    this._pawns = new Map();
    this.playerBody = null;
    this.playerCollider = null;
    this.playerColliders = [];
    this._playerCapsule = null;
    this._playerRenderVelocity = { x: 0, y: 0, z: 0 };
  }

  /**
   * Preload glTF scenes needed for convex/trimesh StaticMesh colliders so
   * `buildFromWorld` can extract geometry synchronously.
   */
  async preloadStaticMeshColliders(gameWorld) {
    if (!gameWorld?.actors || !this.assetResolver?.getMeshUrl) return;
    const urls = new Set();
    for (const actor of gameWorld.actors) {
      const mesh = actor.getComponent?.('StaticMesh');
      if (!mesh?.enabled) continue;
      const f = normalizeStaticMeshFields(mesh);
      if (!f.collidable || (f.collisionType !== 'convex' && f.collisionType !== 'trimesh')) {
        continue;
      }
      if (!f.assetId) continue;
      const path = this.assetResolver.getMeshUrl(f.assetId);
      if (!path) continue;
      urls.add(assetUrl(path) || path);
      urls.add(path);
    }
    await Promise.all([...urls].map((url) => loadGltfScene(url)));
  }

  /**
   * Build static colliders from brush actors and explicit mesh box colliders.
   */
  buildFromWorld(gameWorld) {
    this.clear();
    for (const actor of gameWorld.actors) {
      const convex = actor.getComponent('ConvexBrush');
      if (convex && convex.enabled && convex.collidable !== false && convex.geometry) {
        this._addConvexBrushCollider(actor, convex, gameWorld);
        continue;
      }

      const brush = actor.getComponent('Brush');
      // Subtractive brushes never generate colliders of their own.
      if (brush && brush.enabled && brush.collidable !== false && brush.operation !== 'subtract') {
        this._addBrushColliders(actor, brush, gameWorld);
        continue;
      }

      const piece = actor.getComponent('ModularPiece');
      if (piece && piece.enabled && piece.collidable !== false) {
        this._addModularPieceCollider(actor, piece);
        continue;
      }

      const ramp = actor.getComponent('Ramp');
      if (ramp && ramp.enabled && ramp.collidable !== false) {
        this._addRampCollider(actor, ramp);
        continue;
      }

      const stair = actor.getComponent('Stair');
      if (stair && stair.enabled && stair.collidable !== false) {
        this._addStairColliders(actor, stair);
        continue;
      }

      const column = actor.getComponent('Column');
      if (column && column.enabled && column.collidable !== false) {
        this._addColumnCollider(actor, column);
        continue;
      }

      const arch = actor.getComponent('Arch');
      if (arch && arch.enabled && arch.collidable !== false) {
        this._addArchColliders(actor, arch);
        continue;
      }

      const curvedWall = actor.getComponent('CurvedWall');
      if (curvedWall && curvedWall.enabled && curvedWall.collidable !== false) {
        this._addCurvedWallColliders(actor, curvedWall);
        continue;
      }

      const mesh = actor.getComponent('StaticMesh');
      if (mesh && mesh.enabled) {
        this._addStaticMeshCollider(actor, mesh);
        continue;
      }

      const primitive = actor.getComponent('PrimitiveMesh');
      if (primitive && primitive.enabled && primitive.collidable !== false) {
        this._addPrimitiveMeshCollider(actor, primitive);
      }
    }
  }

  /**
   * Stair assist probe: a short forward+down cast must hit a ledge within ~0.28 m
   * of the feet. Tall walls fail the down-cast and do not assist.
   */
  canStairAssist(wishX, wishZ, options = {}) {
    return this.canPawnStairAssist('player', wishX, wishZ, options);
  }

  canPawnStairAssist(id, wishX, wishZ, {
    forwardDist = 0.35,
    maxStep = 0.28,
  } = {}) {
    const record = this.getPawn?.(id);
    if (!this.world || !record?.body || !record.collider || !record.capsule) {
      return false;
    }
    const len = Math.hypot(wishX, wishZ);
    if (len < 1e-4) return false;
    const nx = wishX / len;
    const nz = wishZ / len;
    const t = record.body.translation();
    const feetY = t.y - record.capsule.height * 0.5;
    // Start slightly ahead and above the feet, cast down onto a possible riser.
    const origin = {
      x: t.x + nx * forwardDist,
      y: feetY + maxStep + 0.05,
      z: t.z + nz * forwardDist,
    };
    const ray = new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(
      ray,
      maxStep + 0.1,
      true,
      undefined,
      undefined,
      record.collider,
      record.body,
    );
    if (!hit) return false;
    const hitY = origin.y - hit.timeOfImpact;
    const rise = hitY - feetY;
    return rise > 0.02 && rise <= maxStep;
  }

  /** Test helper: number of colliders for an actor brush body. */
  getColliderCount(actorId) {
    return this._bodies.get(actorId)?.colliders?.length || 0;
  }

  /**
   * Test helper: cuboid half-extents (meters) for the first collider of an actor.
   * Returns null when missing or not a cuboid.
   */
  getColliderHalfExtents(actorId) {
    const collider = this._bodies.get(actorId)?.colliders?.[0];
    if (!collider || typeof collider.halfExtents !== 'function') return null;
    try {
      const he = collider.halfExtents();
      return { x: he.x, y: he.y, z: he.z };
    } catch {
      return null;
    }
  }

  /**
   * Test helper: collider translation relative to its rigid body (local offset).
   */
  getColliderLocalTranslation(actorId) {
    const collider = this._bodies.get(actorId)?.colliders?.[0];
    if (!collider || typeof collider.translationWrtParent !== 'function') return null;
    try {
      const t = collider.translationWrtParent();
      if (!t) return { x: 0, y: 0, z: 0 };
      return { x: t.x, y: t.y, z: t.z };
    } catch {
      return null;
    }
  }

  /**
   * Meter-space copies of static Play colliders (brushes, stairs, meshes).
   * Ragdoll worlds install these so limps hit the same walls as locomotion.
   */
  exportStaticColliderSnapshots() {
    return snapshotStaticCollidersFromBodies(this._bodies);
  }

  /** Drop leftover frame time (Play start / tab resume). */
  resetAccumulator() {
    this._accumulator = 0;
  }

  /**
   * Advance simulation with a fixed timestep and capped catch-up substeps.
   * Frame `dt` only feeds the accumulator — rendering stays independent.
   */
  step(frameDt) {
    if (!this.world) return 0;
    const dt = Math.max(0, Number(frameDt) || 0);
    this._accumulator += dt;
    const maxAccum = this.fixedDt * this.maxSubsteps;
    if (this._accumulator > maxAccum) {
      this._accumulator = maxAccum;
    }
    this.world.timestep = this.fixedDt;
    let steps = 0;
    while (this._accumulator >= this.fixedDt && steps < this.maxSubsteps) {
      this.world.step();
      this._accumulator -= this.fixedDt;
      steps += 1;
    }
    if (steps > 0) this._capturePlayerRenderVelocity();
    return steps;
  }

  /** Remember the solved pawn velocities used to draw between fixed steps. */
  _capturePlayerRenderVelocity() {
    this._captureAllPawnRenderVelocities?.();
    if (!this.playerBody) {
      this._playerRenderVelocity = { x: 0, y: 0, z: 0 };
    }
  }

  /** Free the Rapier world. Safe to call repeatedly or before init(). */
  dispose() {
    const world = this.world;
    // Null first so a throwing free() can never leave a half-dead world behind.
    this.world = null;
    this._bodies.clear();
    this._pawns = new Map();
    this._droppedWeapons = new Map();
    this.playerBody = null;
    this.playerCollider = null;
    this.playerColliders = [];
    this._playerCapsule = null;
    this._playerRenderVelocity = { x: 0, y: 0, z: 0 };
    this.resetAccumulator();
    if (!world) return;
    try {
      world.free();
    } catch (err) {
      console.warn('PhysicsWorld: failed to free Rapier world', err);
    }
  }
}

installMethods(PhysicsWorld, [
  StaticMeshColliderMethods,
  BrushColliderMethods,
  ArchitectureColliderMethods,
  ModularPieceColliderMethods,
  PlayerPhysicsMethods,
  PlayHitQueryMethods,
  DroppedWeaponPhysicsMethods,
]);
