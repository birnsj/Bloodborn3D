import { Component } from '../core/Component.js';

/**
 * Level actor that plays a Content Browser particle system asset.
 * Engine-neutral: stores the asset id only; Three.js visuals live in runtime.
 */
export class ParticleEmitterComponent extends Component {
  constructor({
    id,
    enabled,
    particleAssetId = null,
  } = {}) {
    super({ id, type: ParticleEmitterComponent.componentType, enabled });
    this.particleAssetId = particleAssetId == null || particleAssetId === ''
      ? null
      : String(particleAssetId);
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      enabled: this.enabled,
      particleAssetId: this.particleAssetId,
    };
  }

  static fromJSON(data) {
    return new ParticleEmitterComponent(data || {});
  }
}

ParticleEmitterComponent.componentType = 'ParticleEmitter';
