import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { buildAskProjectContext } from '../editor/askChatgpt/askProjectContext.js';

describe('ask project context', () => {
  it('summarizes level, tallies, and selection', () => {
    const world = new World({ name: 'Test', mapMode: 'subtractive' });
    const wall = new Actor({
      name: 'Wall A',
      components: [new BrushComponent({ operation: 'add' })],
    });
    world.addActor(wall);
    world.addActor(new Actor({ name: 'Prop' }));

    const text = buildAskProjectContext({
      world,
      selectedActorIds: [wall.id],
      levelName: 'room.json',
      mode: 'edit',
      workspace: 'level',
    });
    const data = JSON.parse(text);
    expect(data.levelFile).toBe('room.json');
    expect(data.mapMode).toBe('subtractive');
    expect(data.actorCount).toBe(2);
    expect(data.selectionCount).toBe(1);
    expect(data.selection[0].name).toBe('Wall A');
    expect(data.selection[0].components).toContain(BrushComponent.componentType);
    expect(data.componentTallies.some((t) => t.startsWith(`${BrushComponent.componentType}:`))).toBe(true);
  });
});
