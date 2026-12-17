import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NpcCharacterComponent } from '../components/NpcCharacterComponent.js';
import { createComponentFromJSON, getRegisteredComponentTypes } from '../components/componentRegistry.js';
import { createNpcCharacterActor } from '../editor/npcCharacterFactory.js';

const SRC = path.join(process.cwd(), 'src');

describe('NpcCharacterComponent', () => {
  it('is registered and round-trips JSON', () => {
    expect(getRegisteredComponentTypes()).toContain('NpcCharacter');
    const c = new NpcCharacterComponent({
      characterId: 'char_a',
      animationId: 'anim_b',
      loop: false,
    });
    const json = c.toJSON();
    expect(json.type).toBe('NpcCharacter');
    expect(json.characterId).toBe('char_a');
    expect(json.animationId).toBe('anim_b');
    expect(json.loop).toBe(false);
    const back = createComponentFromJSON(json);
    expect(back).toBeInstanceOf(NpcCharacterComponent);
    expect(back.characterId).toBe('char_a');
    expect(back.animationId).toBe('anim_b');
    expect(back.loop).toBe(false);
  });

  it('defaults empty ids to null and loop to true', () => {
    const c = NpcCharacterComponent.fromJSON({});
    expect(c.characterId).toBeNull();
    expect(c.animationId).toBeNull();
    expect(c.loop).toBe(true);
  });

  it('factory snaps position and attaches the component', () => {
    const actor = createNpcCharacterActor({
      characterId: 'char_x',
      animationId: 'anim_y',
      position: { x: 12, y: 7, z: 33 },
      gridSize: 25,
    });
    const npc = actor.getComponent('NpcCharacter');
    expect(npc?.characterId).toBe('char_x');
    expect(npc?.animationId).toBe('anim_y');
    expect(actor.transform.position.x % 25).toBe(0);
  });

  it('edit mode loads a Characters mesh preview via SceneView', () => {
    const visuals = fs.readFileSync(
      path.join(SRC, 'runtime/sceneView/npcCharacterVisuals.js'),
      'utf8',
    );
    expect(visuals).toContain('_addNpcCharacterVisual');
    expect(visuals).toContain('cloneLoadedMesh');
    expect(visuals).toContain('seatNpcMeshFeetOnOrigin');
    expect(visuals).toContain('!this.editMode');
    const sync = fs.readFileSync(path.join(SRC, 'runtime/sceneView/actorSync.js'), 'utf8');
    expect(sync).toContain('_addNpcCharacterVisual');
    const viewport = fs.readFileSync(
      path.join(SRC, 'runtime/sceneView/viewportRendering.js'),
      'utf8',
    );
    expect(viewport).toMatch(/NpcCharacter[\s\S]*entry\.group\.visible = false/);
  });
});
