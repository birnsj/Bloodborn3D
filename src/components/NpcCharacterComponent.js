import { Component } from '../core/Component.js';

/**
 * Level actor that places a Characters-library body for Play.
 * Engine-neutral: ids only; mesh / clip / ragdoll live in runtime.
 */
export class NpcCharacterComponent extends Component {
  constructor({
    id,
    enabled,
    characterId = null,
    animationId = null,
    loop = true,
    materialId = null,
  } = {}) {
    super({ id, type: NpcCharacterComponent.componentType, enabled });
    this.characterId = characterId == null || characterId === ''
      ? null
      : String(characterId);
    this.animationId = animationId == null || animationId === ''
      ? null
      : String(animationId);
    this.loop = loop !== false;
    this.materialId = materialId == null || materialId === ''
      ? null
      : String(materialId);
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      enabled: this.enabled,
      characterId: this.characterId,
      animationId: this.animationId,
      loop: this.loop,
      materialId: this.materialId,
    };
  }

  static fromJSON(data) {
    return new NpcCharacterComponent(data || {});
  }
}

NpcCharacterComponent.componentType = 'NpcCharacter';
