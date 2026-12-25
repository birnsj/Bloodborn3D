/**
 * Level edit overlay: rebuilds wireframes from the same Rapier colliders Play uses.
 * Hidden in Game View and Play. Per-pane Show → Collision toggles visibility only;
 * the rebuild stays alive while the Level editor is in edit mode.
 */
import { PhysicsWorld } from '../PhysicsWorld.js';
import { createColliderDebugGroup } from '../physics/colliderDebugDraw.js';
import { normalizeStaticMeshFields } from '../../components/StaticMeshComponent.js';
import { disposeObject } from './shared.js';

const REBUILD_DELAY_MS = 40;

/** Mesh colliders stay behind Details → Show collision helper. Architecture always draws. */
export function overlaySnapshotsForWorld(world, snapshots) {
  return (snapshots || []).filter((snap) => {
    const actor = snap.actorId ? world?.getActor?.(snap.actorId) : null;
    const mesh = actor?.getComponent?.('StaticMesh');
    if (!mesh) return true;
    return Boolean(normalizeStaticMeshFields(mesh).showCollision);
  });
}

const COLLIDER_COMPONENTS = [
  'ConvexBrush', 'Brush', 'Ramp', 'Stair', 'Column', 'Arch', 'CurvedWall', 'StaticMesh', 'PrimitiveMesh',
  'ModularPiece',
];

/** True when moving this actor can move a collider (its own or a child's). */
export function actorAffectsColliders(actor, world) {
  if (!actor) return false;
  if (COLLIDER_COMPONENTS.some((type) => actor.getComponent?.(type))) return true;
  return (world?.actors || []).some(
    (child) => child.parentId === actor.id && actorAffectsColliders(child, world),
  );
}

export class LevelCollisionOverlayMethods {
  /**
   * Rapier overlay stays built in edit mode so per-pane Show flags can hide it.
   * The standalone player turns it off: it never shows edit overlays.
   */
  _levelCollisionShouldBuild() {
    return this.levelCollisionEnabled !== false && Boolean(this.editMode) && Boolean(this.world);
  }

  /** Wireframes of hidden actors and layers are hidden with them. */
  _applyLevelCollisionActorVisibility(world = this.world) {
    for (const mesh of this._levelCollisionOverlay?.children || []) {
      const actor = world?.getActor?.(mesh.userData.actorId);
      mesh.visible = !actor || this._isActorEditorVisible?.(actor, world) !== false;
    }
  }

  _levelCollisionVisible() {
    return this._levelCollisionShouldBuild()
      && (this._gameViewShows?.('collision') ?? !this.gameView)
      && this.showCollision !== false;
  }

  _applyLevelCollisionVisibility() {
    if (!this._levelCollisionOverlay) return;
    this._levelCollisionOverlay.visible = this._levelCollisionVisible();
  }

  requestLevelCollisionOverlay() {
    if (!this._levelCollisionShouldBuild()) {
      this._clearLevelCollisionOverlay();
      return;
    }
    this._applyLevelCollisionVisibility();
    // Don't restart a pending debounce: a steady stream of requests (a gizmo drag)
    // would postpone the rebuild forever and the wireframes would never appear.
    if (this._levelCollisionTimer || this._levelCollisionBuilding) {
      this._levelCollisionDirty = true;
      return;
    }
    this._levelCollisionTimer = setTimeout(() => {
      this._levelCollisionTimer = null;
      void this._rebuildLevelCollisionOverlay();
    }, REBUILD_DELAY_MS);
  }

  async _rebuildLevelCollisionOverlay() {
    if (!this._levelCollisionShouldBuild()) return;
    const world = this.world;
    const token = (this._levelCollisionToken = (this._levelCollisionToken || 0) + 1);
    this._levelCollisionBuilding = true;
    this._levelCollisionDirty = false;
    if (!this._levelCollisionPhysics) this._levelCollisionPhysics = new PhysicsWorld();
    const physics = this._levelCollisionPhysics;
    physics.setAssetResolver(this.assetResolver);
    try {
      await physics.init();
      if (token !== this._levelCollisionToken || this.world !== world) {
        physics.dispose();
        return;
      }
      await physics.preloadStaticMeshColliders(world);
      if (token !== this._levelCollisionToken || this.world !== world) {
        physics.dispose();
        return;
      }
      physics.buildFromWorld(world);
      const snapshots = overlaySnapshotsForWorld(world, physics.exportStaticColliderSnapshots());
      physics.dispose();
      if (token !== this._levelCollisionToken || !this._levelCollisionShouldBuild()) return;
      this._clearLevelCollisionMeshes();
      const group = createColliderDebugGroup(snapshots);
      this._levelCollisionOverlay = group;
      this.scene.add(group);
      this._applyLevelCollisionActorVisibility(world);
      this._applyLevelCollisionVisibility();
    } catch (err) {
      physics.dispose();
      console.warn('[BloodBound] level collision overlay failed', err);
    } finally {
      this._levelCollisionBuilding = false;
      if (this._levelCollisionDirty && this._levelCollisionShouldBuild()) {
        this._levelCollisionDirty = false;
        this.requestLevelCollisionOverlay();
      }
    }
  }

  _clearLevelCollisionMeshes() {
    if (!this._levelCollisionOverlay) return;
    this.scene?.remove(this._levelCollisionOverlay);
    disposeObject(this._levelCollisionOverlay);
    this._levelCollisionOverlay = null;
  }

  _clearLevelCollisionOverlay() {
    this._levelCollisionToken = (this._levelCollisionToken || 0) + 1;
    this._levelCollisionDirty = false;
    if (this._levelCollisionTimer) {
      clearTimeout(this._levelCollisionTimer);
      this._levelCollisionTimer = null;
    }
    this._clearLevelCollisionMeshes();
    this._levelCollisionPhysics?.dispose?.();
  }
}
