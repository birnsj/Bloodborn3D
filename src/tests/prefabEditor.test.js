import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { capturePrefabActorsFromWorld, prefabDefinitionFromOwnedWorld } from '../editor/prefabs/prefabEditorCapture.js';
import { pickDefaultPrefabAssetId } from '../editor/prefabs/useOpenPrefabEditor.js';
import { PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';
import { DOCK_PANELS } from '../editor/layout/dockLayout.js';
import { WORKSPACE_TOOL_PANEL_IDS } from '../editor/layout/workspaceToolDock.js';

describe('prefab editor', () => {
  it('registers a floating Prefab Editor panel beside the other asset tools', () => {
    expect(DOCK_PANELS.prefabEditor.id).toBe('prefabEditor');
    expect(WORKSPACE_TOOL_PANEL_IDS).toContain('prefabEditor');
  });

  it('prefers the Pistol when the library has the engine weapons', () => {
    expect(pickDefaultPrefabAssetId({
      assets: [
        { id: WEAPON_PREFAB_ID, kind: 'prefab', name: 'Weapon' },
        { id: PISTOL_PREFAB_ID, kind: 'prefab', name: 'Pistol' },
      ],
    })).toBe(PISTOL_PREFAB_ID);
  });

  it('captures owned-map actors without remapping template ids', () => {
    const world = new World({ name: 'Prefab', schemaVersion: 2 });
    world.addActor(new Actor({
      id: 'tpl_root',
      name: 'Root',
      transform: new Transform({ position: { x: 10, y: 20, z: 30 } }),
      components: [new BrushComponent({ id: 'c1', size: { x: 50, y: 50, z: 50 } })],
    }));
    const captured = capturePrefabActorsFromWorld(world);
    expect(captured.actors[0].id).toBe('tpl_root');
    expect(captured.rootTemplateIds).toEqual(['tpl_root']);
    const def = prefabDefinitionFromOwnedWorld(world, { id: 'prefab_room', name: 'Room' });
    expect(def.actors[0].transform.position.x).toBe(10);
  });
});
