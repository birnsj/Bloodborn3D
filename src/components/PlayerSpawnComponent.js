import { Component } from '../core/Component.js';

/**
 * Marks an actor as the Play-mode spawn point.
 * Optional characterId binds a Characters-library pawn + play settings.
 */
export class PlayerSpawnComponent extends Component {
  constructor({
    id,
    enabled,
    eyeHeight = 160,
    moveSpeed = 450,
    characterId = null,
  } = {}) {
    super({ id, type: PlayerSpawnComponent.componentType, enabled });
    this.eyeHeight = eyeHeight;
    this.moveSpeed = moveSpeed;
    this.characterId = characterId == null || characterId === ''
      ? null
      : String(characterId);
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      enabled: this.enabled,
      eyeHeight: this.eyeHeight,
      moveSpeed: this.moveSpeed,
      characterId: this.characterId,
    };
  }

  static fromJSON(data) {
    return new PlayerSpawnComponent(data);
  }
}

PlayerSpawnComponent.componentType = 'PlayerSpawn';
