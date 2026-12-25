import { Component } from '../core/Component.js';
import {
  normalizeShape,
  normalizeShapeParams,
  shapeBoundsLocalEu,
  shapeDimensionsEu,
  validateShapeParams,
} from '../geometry/modularPiece/shapes.js';
import { normalizeGridSettings } from '../materials/modularGridSpec.js';

export const MODULAR_PIECE_VERSION = 1;
export const MODULAR_PIECE_PIVOT = 'bottom-center';
export const DEFAULT_MODULAR_PIECE_COLOR = '#8a9099';

/**
 * Dimensioned blockout piece. The actor origin is the bottom-center of its bounds.
 * Stored dimensions and bounds are derived from shape + params and are written so
 * other tools (and later replacement meshes) can read them without building geometry.
 */
export class ModularPieceComponent extends Component {
  constructor({
    id,
    enabled,
    version = MODULAR_PIECE_VERSION,
    shape = 'box',
    params = {},
    color = DEFAULT_MODULAR_PIECE_COLOR,
    materialId = null,
    textureAssetId = null,
    grid = {},
    naming = {},
    collidable = true,
  } = {}) {
    super({ id, type: ModularPieceComponent.componentType, enabled });
    this.version = Number(version) || MODULAR_PIECE_VERSION;
    this.shape = normalizeShape(shape);
    this.params = normalizeShapeParams(this.shape, params);
    this.color = color || DEFAULT_MODULAR_PIECE_COLOR;
    this.materialId = materialId || null;
    this.textureAssetId = textureAssetId || null;
    this.grid = normalizeGridSettings(grid);
    this.naming = { auto: naming?.auto !== false };
    this.collidable = collidable !== false;
  }

  get isValid() {
    return validateShapeParams(this.shape, this.params).length === 0;
  }

  get dimensionsEu() {
    return shapeDimensionsEu(this.shape, this.params);
  }

  get boundsLocalEu() {
    return shapeBoundsLocalEu(this.shape, this.params);
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      enabled: this.enabled,
      version: this.version,
      shape: this.shape,
      params: structuredClone(this.params),
      dimensionsEu: this.dimensionsEu,
      boundsLocalEu: this.boundsLocalEu,
      pivot: MODULAR_PIECE_PIVOT,
      color: this.color,
      materialId: this.materialId,
      textureAssetId: this.textureAssetId,
      grid: structuredClone(this.grid),
      naming: { ...this.naming },
      collidable: this.collidable,
    };
  }

  static fromJSON(data) {
    return new ModularPieceComponent(data);
  }
}

ModularPieceComponent.componentType = 'ModularPiece';
