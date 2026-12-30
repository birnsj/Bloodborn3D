import { describe, expect, it } from 'vitest';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { prefabDefinitionFromOwnedWorld } from '../editor/prefabs/prefabEditorCapture.js';
import { ownedMapActorKind } from '../editor/ownedMap/ownedMapHierarchy.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { World } from '../core/World.js';

describe('prefab editor NPC', () => {
  it('places an NPC on a blank owned map and captures character and animation', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const actor = session.placeNpcCharacter({ x: 0, y: 0, z: 0 });
    expect(actor.getComponent('NpcCharacter')).toBeTruthy();
    expect(ownedMapActorKind(session.world.getActor(actor.id))).toBe('npc');
    expect(session.selectedActorIds).toEqual([actor.id]);

    expect(session.updateSelectedNpcCharacter({
      characterId: 'char_5168eabbe8e0',
      animationId: 'anim_15061e69f8f0',
    })).toBe(true);

    const captured = prefabDefinitionFromOwnedWorld(session.world, {
      id: 'prefab_enemy_npc',
      name: 'Enemy Npc',
      health: createDefaultHealthBlock(),
    });
    const npc = captured.actors[0].components.find((c) => c.type === 'NpcCharacter');
    expect(npc.characterId).toBe('char_5168eabbe8e0');
    expect(npc.animationId).toBe('anim_15061e69f8f0');
    expect(captured.health.startingHealth).toBe(100);

    const placedWorld = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(captured, placedWorld, { position: { x: 50, y: 0, z: 0 } });
    expect(placed.actors[0].getComponent('NpcCharacter').characterId).toBe('char_5168eabbe8e0');
    expect(placed.actors[0].getComponent('NpcCharacter').animationId).toBe('anim_15061e69f8f0');
  });

  it('undoes NPC placement and character assignment', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const actor = session.placeNpcCharacter({ x: 0, y: 0, z: 0 });
    session.updateSelectedNpcCharacter({ characterId: 'char_5168eabbe8e0' });
    session.undo();
    expect(session.world.getActor(actor.id).getComponent('NpcCharacter').characterId).toBeNull();
    session.undo();
    expect(session.world.actors).toHaveLength(0);
  });
});
