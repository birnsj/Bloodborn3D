// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { getWorldTransform } from '../../core/hierarchy.js';
import { createThreeMaterial, assetUrl } from '../materialFactory.js';
import { createThreeLightFromComponent, ensureRectAreaLightUniforms } from '../createThreeLight.js';
import { createThreeEnvironmentFromComponent, rebuildDecalGeometry } from '../createThreeEnvironment.js';
import { createThreePrimitiveVisual } from '../createThreePrimitive.js';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import { createParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { normalizePrimitiveMeshFields } from '../../components/PrimitiveMeshComponent.js';
import { normalizeEnvironmentFields } from '../../components/EnvironmentComponent.js';
import { activeSkyboxAssetId } from '../../rules/skyboxActorRule.js';
import { disposeObject } from './shared.js';
import { createLightIconSprite, createLensflareIconSprite } from './lightIcons.js';

export class LightEnvironmentVisualMethods {
  _addPrimitiveMeshVisual(group, actor, comp, syncToken) {
    const holder = new THREE.Group();
    holder.userData.bbPrimitiveHolder = true;
    holder.userData.actorId = actor.id;
    group.add(holder);
    void this._finishPrimitiveMeshVisual(holder, actor, comp, syncToken);
  }

  async _finishPrimitiveMeshVisual(holder, actor, comp, syncToken) {
    const visualEpoch = this._actorMeshes.get(actor.id)?.visualEpoch;
    const resolver = this.assetResolver;
    const mapResolver = (assetId) => {
      if (resolver?.getTextureAsset) {
        const src = resolver.getTextureAsset(assetId);
        if (!src?.url) return null;
        return { url: assetUrl(src.url) || src.url, meta: src.meta, path: src.path };
      }
      const path = resolver?.getTextureUrl?.(assetId);
      return path ? (assetUrl(path) || path) : null;
    };
    let built;
    try {
      built = await createThreePrimitiveVisual(comp, {
        createMaterial: async (materialId) => {
          if (!materialId || !resolver?.getMaterialDefinition) return null;
          const def = await resolver.getMaterialDefinition(materialId);
          if (!def) return null;
          return createThreeMaterial(def, mapResolver, {
            maxAnisotropy: this.maxAnisotropy,
          });
        },
      });
    } catch (err) {
      console.warn('[BloodBound] primitive build failed', actor?.id, err);
      return;
    }
    if (!this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) {
      built.dispose?.();
      if (built.root) disposeObject(built.root);
      return;
    }
    while (holder.children.length) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject(child);
    }
    holder.add(built.root);
    holder.userData.bbPrimitiveDispose = built.dispose;
    built.root.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.pickable = true;
        this._stampActorVisual(obj, actor.id);
      }
    });
    // Cache geometry positions (meters) for physics trimesh/convex rebuilds.
    const entry = this._actorMeshes.get(actor.id);
    if (entry && built.mesh?.geometry) {
      entry.primitiveGeometry = built.mesh.geometry;
      entry.primitiveFields = normalizePrimitiveMeshFields(comp);
    }
    if (this.selectedActorIds.includes(actor.id)) {
      this.setSelection(this.selectedActorIds);
    }
  }

  /**
   * Async light visual (spot maps / lensflare textures). Placeholder root is sync so
   * transforms and pick gizmos appear immediately.
   */
  _addLightVisual(group, actor, comp, syncToken, world = actor.world) {
    if (comp.lightType === 'rectArea') ensureRectAreaLightUniforms();
    const holder = new THREE.Group();
    holder.userData.bbLightHolder = true;
    holder.userData.actorId = actor.id;
    group.add(holder);
    if (this.editMode) {
      const gizmo = this._createLightGizmo(comp, actor.id);
      gizmo.visible = this.lightHelpersVisible !== false;
      group.add(gizmo);
    }
    void this._finishLightVisual(holder, actor, comp, syncToken, world);
  }

  async _finishLightVisual(holder, actor, comp, syncToken, world) {
    const visualEpoch = this._actorMeshes.get(actor.id)?.visualEpoch;
    const resolveTextureUrl = (assetId) => {
      const path = this.assetResolver?.getTextureUrl?.(assetId);
      return path ? (assetUrl(path) || path) : null;
    };
    const getLensflareDefinition = (id) => this.assetResolver?.getLensflareDefinition?.(id) ?? null;
    let built;
    try {
      built = await createThreeLightFromComponent(comp, {
        resolveTextureUrl,
        getLensflareDefinition,
        maxAnisotropy: this.maxAnisotropy,
        maxShadowMapSize: this.getRenderQualityBudget().shadowMapMax,
      });
    } catch (err) {
      console.warn('[BloodBound] light build failed', actor?.id, err);
      return;
    }
    if (!this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) {
      built.dispose?.();
      if (built.root) disposeObject(built.root);
      return;
    }
    // Free prior light GPU (shadow maps / spot maps) before replacing children.
    if (typeof holder.userData.bbLightDispose === 'function') {
      try { holder.userData.bbLightDispose(); } catch { /* ignore */ }
      holder.userData.bbLightDispose = null;
    }
    while (holder.children.length) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject(child);
    }
    holder.add(built.root);
    holder.userData.bbLightDispose = built.dispose;
    holder.userData.bbLightRef = built.light;
    // Target lives as a sibling of the light under built.root when present.
    this._applyLightTargetAim(built.light.parent || holder, built.light, comp, world);
    built.helper?.update?.();
  }

  _addParticleEmitterVisual(group, actor, comp, syncToken) {
    const holder = new THREE.Group();
    holder.userData.bbParticleHolder = true;
    holder.userData.actorId = actor.id;
    holder.userData.pickable = true;
    group.add(holder);
    if (this.editMode) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshBasicMaterial({
          color: 0xffaa44,
          depthTest: false,
          transparent: true,
          opacity: 0.9,
        }),
      );
      marker.userData.actorId = actor.id;
      marker.userData.pickable = true;
      marker.userData.editorOnly = true;
      marker.userData.bbParticleHandle = true;
      group.add(marker);
    }
    void this._finishParticleEmitterVisual(holder, actor, comp, syncToken);
  }

  async _finishParticleEmitterVisual(holder, actor, comp, syncToken) {
    const visualEpoch = this._actorMeshes.get(actor.id)?.visualEpoch;
    const assetId = comp.particleAssetId || null;
    let def = null;
    if (assetId && this.assetResolver?.getParticleDefinition) {
      try {
        def = await this.assetResolver.getParticleDefinition(assetId);
      } catch (err) {
        console.warn('[BloodBound] particle definition load failed', assetId, err);
      }
    }
    if (!def) {
      // Toolbar place with no asset yet — still show a default spray so placement is obvious.
      def = createParticleSystemDefinition({ name: 'Default Particles' });
    }
    const resolveTextureUrl = (id) => {
      const path = this.assetResolver?.getTextureUrl?.(id);
      return path ? (assetUrl(path) || path) : null;
    };
    let built;
    try {
      built = await createParticleEmitterVisual(def, {
        resolveTextureUrl,
        qualityId: this.renderQualityId || this._renderQualityId || undefined,
        editMode: this.editMode !== false,
      });
    } catch (err) {
      console.warn('[BloodBound] particle emitter build failed', actor?.id, err);
      return;
    }
    if (!this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) {
      built.dispose?.();
      if (built.root) disposeObject(built.root);
      return;
    }
    while (holder.children.length) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject(child);
    }
    holder.add(built.root);
    holder.userData.bbEnvDispose = built.dispose;
    if (this.selectedActorIds.includes(actor.id)) {
      this.setSelection(this.selectedActorIds);
    }
  }

  _addEnvironmentVisual(group, actor, comp, syncToken, world = actor.world) {
    const holder = new THREE.Group();
    holder.userData.bbEnvHolder = true;
    holder.userData.actorId = actor.id;
    holder.userData.pickable = true;
    group.add(holder);
    // Editor-only handle so the visual-less Skybox actor can be picked in the viewport.
    if (this.editMode && (comp.envType === 'decal' || comp.envType === 'sky' || comp.envType === 'skybox' || comp.envType === 'planarReflector')) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshBasicMaterial({
          color: comp.envType === 'sky'
            ? 0x88ccff
            : comp.envType === 'skybox'
              ? 0xffcc66
              : comp.envType === 'planarReflector' ? 0x66ddcc : 0xcc8844,
          depthTest: false,
          transparent: true,
          opacity: 0.85,
        }),
      );
      marker.userData.actorId = actor.id;
      marker.userData.pickable = true;
      marker.userData.editorOnly = true;
      marker.userData.bbEnvironmentHandle = true;
      group.add(marker);
    }
    void this._finishEnvironmentVisual(holder, actor, comp, syncToken, world);
  }

  async _finishEnvironmentVisual(holder, actor, comp, syncToken, world) {
    const visualEpoch = this._actorMeshes.get(actor.id)?.visualEpoch;
    const resolveTextureUrl = (assetId) => {
      const path = this.assetResolver?.getTextureUrl?.(assetId);
      return path ? (assetUrl(path) || path) : null;
    };
    let built;
    try {
      built = await createThreeEnvironmentFromComponent(comp, {
        resolveTextureUrl,
        maxAnisotropy: this.maxAnisotropy,
        world,
        actor,
      });
    } catch (err) {
      console.warn('[BloodBound] environment build failed', actor?.id, err);
      return;
    }
    if (!this._isActorVisualCurrent(actor.id, syncToken, visualEpoch)) {
      built.dispose?.();
      if (built.root) disposeObject(built.root);
      return;
    }
    while (holder.children.length) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObject(child);
    }
    holder.add(built.root);
    // Register dispose once on the holder only — tagging both holder and root
    // caused double RT/geo teardown when disposeObject traversed both (C5).
    holder.userData.bbEnvDispose = built.dispose;
    holder.userData.bbEnvKind = built.kind;
    // Async env meshes are added after the sync-time actorId stamp. Without this,
    // pickable probes (and other env meshes) raycast with no actorId and cannot
    // be selected in the viewport.
    built.root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.userData.pickable = true;
      this._stampActorVisual(obj, actor.id);
    });
    if (built.kind === 'decal') {
      this._projectDecal(built.root, actor, comp, world);
    }
    if (built.kind === 'sky') {
      holder.userData.bbPlaceableSky = true;
      built.root.userData.bbPlaceableSky = true;
      this._syncPlaceableSkyPrecedence();
    }
    if (this.selectedActorIds.includes(actor.id)) {
      this.setSelection(this.selectedActorIds);
    }
  }

  _projectDecal(decalRoot, actor, comp, world = actor.world) {
    const def = normalizeEnvironmentFields(comp);
    if (!def.targetActorId || !world) return;
    const targetEntry = this._actorMeshes.get(def.targetActorId);
    if (!targetEntry?.group) return;
    let targetMesh = null;
    targetEntry.group.traverse((obj) => {
      if (targetMesh) return;
      if (obj.isMesh && obj.userData?.pickable !== false && !obj.userData?.editorOnly) {
        targetMesh = obj;
      }
    });
    if (!targetMesh) return;
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    // Projector pose = decal actor world transform.
    const entry = this._actorMeshes.get(actor.id);
    if (entry?.group) {
      entry.group.updateWorldMatrix(true, false);
      entry.group.getWorldPosition(worldPos);
      entry.group.getWorldQuaternion(worldQuat);
    } else {
      const p = actor.transform.position;
      worldPos.set(toMeters(p.x), toMeters(p.y), toMeters(p.z));
      const r = actor.transform.rotation;
      worldQuat.setFromEuler(new THREE.Euler(
        THREE.MathUtils.degToRad(r.x),
        THREE.MathUtils.degToRad(r.y),
        THREE.MathUtils.degToRad(r.z),
      ));
    }
    // DecalGeometry expects world-space projector pose; verts are mesh-local.
    const orient = new THREE.Euler().setFromQuaternion(worldQuat);
    targetMesh.updateWorldMatrix(true, false);
    rebuildDecalGeometry(decalRoot, targetMesh, worldPos, orient, def.decalSize);
  }

  /**
   * Placeable Sky wins over World Settings procedural sky when any enabled
   * placeable Sky actor exists. World.scene.sky JSON is preserved.
   */
  _syncPlaceableSkyPrecedence() {
    // A Skybox actor with an asset owns the sky: placeable Sky meshes are hidden here, and the
    // World Settings sky is suppressed below. Only meshes hidden by this rule are restored later.
    const skyboxOwnsSky = Boolean(activeSkyboxAssetId(this.world));
    let hasPlaceable = false;
    this.scene?.traverse((obj) => {
      if (!obj.userData?.bbPlaceableSky) return;
      if (skyboxOwnsSky && obj.visible) {
        obj.visible = false;
        obj.userData.bbSkyboxHidden = true;
      } else if (!skyboxOwnsSky && obj.userData.bbSkyboxHidden) {
        obj.visible = true;
        obj.userData.bbSkyboxHidden = false;
      }
      if (obj.visible !== false) hasPlaceable = true;
    });
    const suppressWorldSky = hasPlaceable || skyboxOwnsSky;
    const worldSky = this.scene?.getObjectByName?.('WorldSky');
    if (worldSky) {
      worldSky.userData.bbSuppressedByPlaceableSky = suppressWorldSky;
      if (suppressWorldSky) worldSky.visible = false;
    }
    this.worldEnvironment?.setPlaceableSkyActive?.(suppressWorldSky);
  }

  /** Sync factory for tests/benches that stub or call `_createLight` directly. */
  _createLight(comp) {
    // Prefer the async `_addLightVisual` path in production; this sync helper
    // preserves legacy stubbing and unit benches.
    const color = new THREE.Color(comp.color || '#ffffff');
    const intensity = comp.intensity ?? 1;
    const decay = Number.isFinite(Number(comp.decay)) ? Number(comp.decay) : 2;
    let light;
    if (comp.lightType === 'directional') {
      light = new THREE.DirectionalLight(color, intensity);
      light.target.position.set(0, -1, 0);
    } else if (comp.lightType === 'ambient') {
      light = new THREE.AmbientLight(color, intensity);
    } else if (comp.lightType === 'hemisphere') {
      light = new THREE.HemisphereLight(color, new THREE.Color(comp.groundColor || '#444444'), intensity);
    } else if (comp.lightType === 'rectArea') {
      ensureRectAreaLightUniforms();
      light = new THREE.RectAreaLight(color, intensity, toMeters(comp.width || 200), toMeters(comp.height || 200));
      light.rotation.x = -Math.PI / 2;
    } else if (comp.lightType === 'spot') {
      light = new THREE.SpotLight(
        color,
        intensity,
        toMeters(comp.range ?? 1000),
        THREE.MathUtils.degToRad(comp.spotAngle ?? 45),
        comp.spotPenumbra ?? 0.25,
        decay,
      );
      light.target.position.set(0, -1, 0);
    } else {
      light = new THREE.PointLight(color, intensity, toMeters(comp.range ?? 1000), decay);
    }
    if ((light.isDirectionalLight || light.isSpotLight || light.isPointLight) && comp.castShadow) {
      light.castShadow = true;
      const mapSize = Math.max(256, Number(comp.shadowMapSize) || 1024);
      light.shadow.mapSize.set(mapSize, mapSize);
      light.shadow.bias = Number.isFinite(Number(comp.shadowBias)) ? Number(comp.shadowBias) : -0.0005;
      light.shadow.normalBias = Number.isFinite(Number(comp.shadowNormalBias)) ? Number(comp.shadowNormalBias) : 0.04;
      light.shadow.radius = Number.isFinite(Number(comp.shadowRadius)) ? Number(comp.shadowRadius) : 2;
      if (light.isDirectionalLight) {
        const extent = Number.isFinite(Number(comp.shadowCameraSize)) ? Number(comp.shadowCameraSize) : 20;
        light.shadow.camera.left = -extent;
        light.shadow.camera.right = extent;
        light.shadow.camera.top = extent;
        light.shadow.camera.bottom = -extent;
        light.shadow.camera.near = Number(comp.shadowCameraNear) || 0.5;
        light.shadow.camera.far = Number(comp.shadowCameraFar) || 80;
        light.shadow.camera.updateProjectionMatrix();
        light.userData.bbShadowCameraAuthored = {
          near: light.shadow.camera.near,
          far: light.shadow.camera.far,
          size: extent,
        };
      } else {
        const rangeMeters = toMeters(comp.range ?? 1000);
        light.shadow.camera.near = Number(comp.shadowCameraNear) || 0.2;
        light.shadow.camera.far = Number(comp.shadowCameraFar) || Math.max(rangeMeters, 1);
        light.shadow.camera.updateProjectionMatrix();
      }
    }
    if (light.target) {
      const holder = new THREE.Group();
      holder.add(light);
      holder.add(light.target);
      light.target.position.set(0, -1, 0);
      return holder;
    }
    return light;
  }

  _applyLightTargetAim(holder, light, comp, world) {
    if (!light?.target || !holder) return;
    const targetId = comp?.targetActorId;
    if (!targetId || !world?.getActor) {
      light.target.position.set(0, -1, 0);
      light.target.updateMatrixWorld(true);
      return;
    }
    const targetActor = world.getActor(targetId);
    if (!targetActor) {
      light.target.position.set(0, -1, 0);
      light.target.updateMatrixWorld(true);
      return;
    }
    const wt = getWorldTransform(targetActor, world);
    const worldPos = new THREE.Vector3(
      toMeters(wt.position.x),
      toMeters(wt.position.y),
      toMeters(wt.position.z),
    );
    holder.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert();
    light.target.position.copy(worldPos.applyMatrix4(inv));
    light.target.updateMatrixWorld(true);
  }

  _createLightGizmo(comp, actorId) {
    const color = new THREE.Color(comp.color || '#ffffff');
    const gizmo = new THREE.Group();
    gizmo.userData.editorOnly = true;
    gizmo.userData.bbLightGizmo = true;
    gizmo.userData.actorId = actorId;

    // depthWrite:false on all gizmo meshes — Lensflare occlusion samples the
    // framebuffer depth at the light; a depth-writing helper sphere at the same
    // point fully occludes the flare in the editor.
    const gizmoMat = (extra = {}) => new THREE.MeshBasicMaterial({
      color,
      depthWrite: false,
      toneMapped: false,
      ...extra,
    });

    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 14, 14),
      gizmoMat(),
    );
    marker.userData.pickable = true;
    marker.userData.actorId = actorId;
    gizmo.add(marker);

    if (comp.lightType === 'point' || !comp.lightType) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.18, 0.22, 24),
        gizmoMat({
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.7,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.userData.pickable = true;
      gizmo.add(ring);
      if (comp.range) {
        const radius = toMeters(comp.range) * 0.15;
        const guide = new THREE.Mesh(
          new THREE.SphereGeometry(Math.min(Math.max(radius, 0.3), 2.5), 16, 12),
          gizmoMat({
            color: color.clone(),
            wireframe: true,
            transparent: true,
            opacity: 0.65,
          }),
        );
        // Dense latitude/longitude sphere — hide in View→Wireframe (see viewportDisplay).
        guide.userData.denseWireHelper = true;
        guide.userData.pickable = true;
        guide.userData.pickThrough = true;
        gizmo.add(guide);
      }
    } else if (comp.lightType === 'spot') {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.35, 16, 1, true),
        gizmoMat({
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        }),
      );
      cone.rotation.x = Math.PI;
      cone.position.y = -0.1;
      cone.userData.pickable = true;
      cone.userData.pickThrough = true;
      gizmo.add(cone);
    } else if (comp.lightType === 'directional') {
      const arrow = new THREE.ArrowHelper(
        new THREE.Vector3(0, -1, 0),
        new THREE.Vector3(0, 0.2, 0),
        0.6,
        color.getHex(),
        0.15,
        0.1,
      );
      gizmo.add(arrow);
      marker.userData.pickable = true;
    } else if (comp.lightType === 'ambient' || comp.lightType === 'hemisphere') {
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 12, 12),
        gizmoMat({
          wireframe: true,
          transparent: true,
          opacity: 0.5,
        }),
      );
      halo.userData.denseWireHelper = true;
      halo.userData.pickable = true;
      halo.userData.pickThrough = true;
      gizmo.add(halo);
      if (comp.lightType === 'hemisphere') {
        const ground = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
          gizmoMat({
            color: new THREE.Color(comp.groundColor || '#444444'),
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
          }),
        );
        ground.userData.pickable = true;
        ground.userData.pickThrough = true;
        gizmo.add(ground);
      }
    } else if (comp.lightType === 'rectArea') {
      const w = Math.min(Math.max(toMeters(comp.width || 200) * 0.15, 0.2), 1.2);
      const h = Math.min(Math.max(toMeters(comp.height || 200) * 0.15, 0.2), 1.2);
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        gizmoMat({
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        }),
      );
      panel.rotation.x = -Math.PI / 2;
      panel.userData.pickable = true;
      panel.userData.pickThrough = true;
      gizmo.add(panel);
    }

    // 2D icon at the light position: bulb normally, starburst when lensflare is on.
    const icon = comp.lensflareEnabled
      ? createLensflareIconSprite(color)
      : createLightIconSprite(color);
    if (icon) gizmo.add(icon);

    // Screen-sized click target (see picking.js). Never drawn: hidden object and invisible material.
    // The marker and rings are only centimetres across, which made lights hard to click.
    const pickProxy = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    pickProxy.visible = false;
    pickProxy.userData.lightPickProxy = true;
    gizmo.add(pickProxy);

    gizmo.traverse((obj) => {
      if (obj.isMesh || obj.isLine || obj.isObject3D) {
        obj.userData.actorId = actorId;
        if (obj.isMesh || obj.isLine) {
          obj.userData.pickable = true;
          obj.userData.editorOnly = true;
        }
      }
      // ArrowHelper line/cone materials are created internally — force no depth write.
      if (obj.isMesh || obj.isLine) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat) {
            mat.depthWrite = false;
            if ('toneMapped' in mat) mat.toneMapped = false;
          }
        }
      }
    });

    return gizmo;
  }
}
