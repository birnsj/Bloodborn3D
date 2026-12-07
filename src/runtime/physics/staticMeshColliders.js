import RAPIER from '@dimforge/rapier3d-compat';
import { toMeters } from '../../core/units.js';
import { getContentWorldTransform } from '../../core/contentOffset.js';
import {
  peekLoadedMeshMeta,
  peekLoadedMeshScene,
} from '../meshLoader.js';
import { normalizePrimitiveMeshFields } from '../../components/PrimitiveMeshComponent.js';
import {
  normalizeStaticMeshFields,
  assertStaticColliderAllowed,
} from '../../components/StaticMeshComponent.js';
import {
  buildPrimitiveGeometry,
  primitiveGeometryPositionsMeters,
} from '../createThreePrimitive.js';
import {
  extractCollisionGeometryMeters,
  resolveStaticCollisionDims,
} from '../staticMeshGeometry.js';
import { assetUrl } from '../materialFactory.js';
import { halfExtentsFromMeshBounds, normalizePositiveVec3, normalizeFiniteVec3, autoCollisionMode, eulerDegreesToQuat } from './colliderHelpers.js';

/** PhysicsWorld methods: StaticMesh / PrimitiveMesh colliders and the mesh bounds lookups they use. */
export class StaticMeshColliderMethods {
  /**
   * Batch 6 — StaticMesh colliders (none/auto/box/sphere/capsule/cylinder/convex/trimesh).
   * Trimesh/convex require fixed bodies (enforced). Auto prefers box from asset AABB.
   */
  _addStaticMeshCollider(actor, comp) {
    const f = normalizeStaticMeshFields(comp);
    if (!f.collidable || f.collisionType === 'none') return;

    let mode = f.collisionType === 'auto' ? 'box' : f.collisionType;
    const allowed = assertStaticColliderAllowed(mode, 'fixed');
    if (!allowed.ok) {
      console.warn('[BloodBound]', allowed.message, actor?.id);
      mode = 'box';
    }

    const box = this._resolveMeshCollisionBox(f.assetId);
    const dims = resolveStaticCollisionDims(f, box.size, box.center);
    const worldXform = getContentWorldTransform(actor, actor.world || null);
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const sx = Math.abs(scale.x || 1);
    const sy = Math.abs(scale.y || 1);
    const sz = Math.abs(scale.z || 1);

    if (mode === 'box') {
      // _addBoxCollider applies actor scale to half-extents + center.
      this._addBoxCollider(
        actor,
        halfExtentsFromMeshBounds(dims.boxSize),
        dims.offsetMeters,
      );
      return;
    }

    if (mode === 'sphere' || mode === 'capsule' || mode === 'cylinder') {
      const center = dims.offsetMeters;
      const pos = worldXform.position;
      const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
      const desc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
        .setRotation(eulerDegreesToQuat(rot));
      const body = this.world.createRigidBody(desc);
      let colliderDesc;
      if (mode === 'sphere') {
        const r = Math.max(0.01, dims.radius * Math.max(sx, sy, sz));
        colliderDesc = RAPIER.ColliderDesc.ball(r)
          .setTranslation(center.x * sx, center.y * sy, center.z * sz);
      } else if (mode === 'capsule') {
        const r = Math.max(0.01, dims.radius * Math.max(sx, sz));
        const halfH = Math.max(0.01, dims.height * 0.5 * sy);
        colliderDesc = RAPIER.ColliderDesc.capsule(halfH, r)
          .setTranslation(center.x * sx, center.y * sy, center.z * sz);
      } else {
        const r = Math.max(0.01, dims.radius * Math.max(sx, sz));
        const halfH = Math.max(0.01, dims.height * 0.5 * sy);
        colliderDesc = RAPIER.ColliderDesc.cylinder(halfH, r)
          .setTranslation(center.x * sx, center.y * sy, center.z * sz);
      }
      colliderDesc.setFriction(0.9);
      const collider = this.world.createCollider(colliderDesc, body);
      this._bodies.set(actor.id, { body, colliders: [collider], actor });
      return;
    }

    // convex / trimesh — sync build uses cached glTF verts; AABB fallback if not loaded yet.
    const url = this.assetResolver?.getMeshUrl?.(f.assetId);
    const resolvedUrl = url ? (assetUrl(url) || url) : null;
    const geometryRoot = resolvedUrl
      ? (peekLoadedMeshScene(resolvedUrl) || peekLoadedMeshScene(url))
      : null;

    if (!geometryRoot) {
      this._addBoxCollider(
        actor,
        halfExtentsFromMeshBounds(box.size),
        dims.offsetMeters,
      );
      return;
    }

    const { positions, indices } = extractCollisionGeometryMeters(geometryRoot, scale);
    if (!positions.length) {
      const half = halfExtentsFromMeshBounds(box.size);
      this._addBoxCollider(actor, half, dims.offsetMeters);
      return;
    }

    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);
    let colliderDesc = null;
    try {
      if (mode === 'trimesh') {
        colliderDesc = RAPIER.ColliderDesc.trimesh(positions, indices);
      } else {
        colliderDesc = RAPIER.ColliderDesc.convexHull(positions);
      }
    } catch (err) {
      console.warn('[BloodBound] static mesh collider failed', actor?.id, err);
    }
    if (!colliderDesc) {
      this.world.removeRigidBody(body);
      const half = halfExtentsFromMeshBounds(box.size);
      this._addBoxCollider(actor, half, dims.offsetMeters);
      return;
    }
    colliderDesc.setFriction(0.9);
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }

  /**
   * Batch 5 — native/procedural props. Prefer Rapier primitives; convex/trimesh for complex shapes.
   * Visual vs collision: cone uses cylinder approx unless collisionType is convex/trimesh;
   * text uses an AABB box; high-segment displacement meshes may use convex hull of the visual.
   */
  _addPrimitiveMeshCollider(actor, comp) {
    const f = normalizePrimitiveMeshFields(comp);
    let mode = f.collisionType === 'auto' ? autoCollisionMode(f.primitive) : f.collisionType;
    if (mode === 'none') return;

    const worldXform = getContentWorldTransform(actor, actor.world || null);
    const pos = worldXform.position;
    const rot = worldXform.rotation || { x: 0, y: 0, z: 0 };
    const scale = worldXform.scale || { x: 1, y: 1, z: 1 };
    const sx = Math.abs(scale.x || 1);
    const sy = Math.abs(scale.y || 1);
    const sz = Math.abs(scale.z || 1);

    const desc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z))
      .setRotation(eulerDegreesToQuat(rot));
    const body = this.world.createRigidBody(desc);

    let colliderDesc = null;
    try {
      if (mode === 'box') {
        const hx = Math.max(0.01, toMeters(f.width || f.radius * 2 || 100) * 0.5 * sx);
        const hy = Math.max(0.01, toMeters(
          f.primitive === 'plane' ? 2 : (f.height || f.length || f.radius * 2 || 100),
        ) * 0.5 * sy);
        const hz = Math.max(0.01, toMeters(f.depth || f.radius * 2 || 100) * 0.5 * sz);
        colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
      } else if (mode === 'sphere') {
        const r = Math.max(0.01, toMeters(f.radius) * Math.max(sx, sy, sz));
        colliderDesc = RAPIER.ColliderDesc.ball(r);
      } else if (mode === 'capsule') {
        const r = Math.max(0.01, toMeters(f.radius) * Math.max(sx, sz));
        const half = Math.max(0.01, toMeters(f.length) * 0.5 * sy);
        colliderDesc = RAPIER.ColliderDesc.capsule(half, r);
      } else if (mode === 'cylinder') {
        const r = Math.max(0.01, toMeters(Math.max(f.radius, f.radiusTop, f.radiusBottom)) * Math.max(sx, sz));
        const half = Math.max(0.01, toMeters(f.height) * 0.5 * sy);
        colliderDesc = RAPIER.ColliderDesc.cylinder(half, r);
      } else if (mode === 'convex' || mode === 'trimesh') {
        if (f.primitive === 'text') {
          const hx = Math.max(0.01, toMeters(f.textSize * Math.max(1, f.text.length) * 0.35) * sx);
          const hy = Math.max(0.01, toMeters(f.textSize) * 0.5 * sy);
          const hz = Math.max(0.01, toMeters(f.textHeight || 8) * 0.5 * sz);
          colliderDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
        } else {
          let geometry = null;
          try {
            geometry = buildPrimitiveGeometry({ ...f, primitive: f.primitive === 'text' ? 'box' : f.primitive });
          } catch {
            geometry = null;
          }
          if (geometry) {
            const flat = primitiveGeometryPositionsMeters(geometry);
            geometry.dispose();
            // Apply actor scale into local points.
            const scaled = new Float32Array(flat.length);
            for (let i = 0; i < flat.length; i += 3) {
              scaled[i] = flat[i] * (scale.x || 1);
              scaled[i + 1] = flat[i + 1] * (scale.y || 1);
              scaled[i + 2] = flat[i + 2] * (scale.z || 1);
            }
            if (mode === 'trimesh') {
              // Build a trivial sequential index for non-indexed buffers.
              const posAttrCount = scaled.length / 3;
              const indices = [];
              for (let i = 0; i + 2 < posAttrCount; i += 3) {
                indices.push(i, i + 1, i + 2);
              }
              colliderDesc = RAPIER.ColliderDesc.trimesh(scaled, new Uint32Array(indices));
            } else {
              colliderDesc = RAPIER.ColliderDesc.convexHull(scaled);
            }
          }
        }
      }
    } catch (err) {
      console.warn('[BloodBound] primitive collider failed', actor?.id, err);
      colliderDesc = null;
    }

    if (!colliderDesc) {
      // Fallback AABB so props stay solid in Play.
      colliderDesc = RAPIER.ColliderDesc.cuboid(
        Math.max(0.01, toMeters(50) * sx),
        Math.max(0.01, toMeters(50) * sy),
        Math.max(0.01, toMeters(50) * sz),
      );
    }
    colliderDesc.setFriction(0.9);
    const collider = this.world.createCollider(colliderDesc, body);
    this._bodies.set(actor.id, { body, colliders: [collider], actor });
  }

  /**
   * Resolve mesh AABB size + local center in meters.
   * Prefers live glTF cache (includes off-origin center), then registry meta.
   */
  _resolveMeshCollisionBox(assetId) {
    const live = this._peekLiveMeshMeta(assetId);
    const size = normalizePositiveVec3(live?.boundingBoxMeters)
      || this._resolveMeshBoundsMeters(assetId)
      || { x: 1, y: 1, z: 1 };
    const center = normalizeFiniteVec3(live?.boundingBoxCenterMeters)
      || this._resolveMeshBoundsCenterMeters(assetId)
      || { x: 0, y: 0, z: 0 };
    return { size, center };
  }

  _peekLiveMeshMeta(assetId) {
    if (!assetId) return null;
    const url = this.assetResolver?.getMeshUrl?.(assetId);
    return peekLoadedMeshMeta(url);
  }

  /**
   * Resolve mesh AABB size in meters from the asset registry / resolver.
   * @returns {{ x: number, y: number, z: number }|null}
   */
  _resolveMeshBoundsMeters(assetId) {
    if (!assetId) return null;
    return normalizePositiveVec3(this.assetResolver?.getMeshBoundsMeters?.(assetId));
  }

  _resolveMeshBoundsCenterMeters(assetId) {
    if (!assetId) return null;
    return normalizeFiniteVec3(this.assetResolver?.getMeshBoundsCenterMeters?.(assetId));
  }
}
