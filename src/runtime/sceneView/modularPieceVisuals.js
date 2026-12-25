// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { isModularGridMaterialId } from '../../materials/modularGridSpec.js';
import { inspectGeometryUvChannels } from '../../assets/textureUvChannels.js';
import { createModularPieceGeometry } from '../modularPieceGeometry.js';
import { createThreeMaterial, createFallbackBrushMaterial, assetUrl } from '../materialFactory.js';
import { createBrushEdgeLines } from './geometryVisuals.js';
import { disposeMaterial } from './shared.js';

export class ModularPieceVisualMethods {
  _addModularPieceVisual(group, actor, comp, syncToken) {
    const geometry = createModularPieceGeometry(comp);
    if (!geometry) {
      if (!this.editMode) return;
      // Invalid parameters still need something to click so they can be fixed.
      const ghost = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(0.5, 0.5, 0.5)),
        new THREE.LineBasicMaterial({ color: 0xaa3344, transparent: true, opacity: 0.7 }),
      );
      ghost.userData.actorId = actor.id;
      ghost.userData.pickable = true;
      ghost.userData.editorOnly = true;
      group.add(ghost);
      return;
    }

    const material = createFallbackBrushMaterial(comp.color, { editMode: this.editMode });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.actorId = actor.id;
    mesh.userData.pickable = true;
    mesh.userData.modularPiece = true;
    group.add(mesh);

    if (this.editMode) group.add(createBrushEdgeLines(geometry, actor.id, 20));

    void this._applyModularPieceMaterial(mesh, comp, syncToken);
  }

  /** Grid materials are shared by many pieces, so each piece tints its own copy. */
  async _applyModularPieceMaterial(mesh, comp, syncToken) {
    const resolver = this.assetResolver;
    if (!comp.materialId || !resolver?.getMaterialDefinition) return;
    const actorId = mesh.userData?.actorId;
    const visualEpoch = mesh.userData?.visualEpoch;
    const stillCurrent = () => this._isActorVisualCurrent(actorId, syncToken, visualEpoch);

    const mapResolver = (assetId) => {
      if (resolver.getTextureAsset) {
        const src = resolver.getTextureAsset(assetId);
        if (!src?.url) return null;
        return { url: assetUrl(src.url) || src.url, meta: src.meta, path: src.path };
      }
      return resolver.getTextureUrl ? assetUrl(resolver.getTextureUrl(assetId)) : null;
    };

    const definition = await resolver.getMaterialDefinition(comp.materialId);
    if (!stillCurrent() || !definition) return;
    const material = await createThreeMaterial(definition, mapResolver, {
      maxAnisotropy: this.maxAnisotropy,
      availableUvChannels: inspectGeometryUvChannels(mesh).channels,
    });
    if (!stillCurrent()) {
      disposeMaterial(material);
      return;
    }
    if (isModularGridMaterialId(comp.materialId) && material.color) {
      material.color.multiply(new THREE.Color(comp.color));
    }
    const previous = mesh.material;
    mesh.material = material;
    disposeMaterial(previous);
  }
}
