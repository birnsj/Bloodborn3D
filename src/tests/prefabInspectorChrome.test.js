// @vitest-environment jsdom
/**
 * Prefab Editor and owned-map inspectors use shared pickers, scrub numbers,
 * and Location / Rotation / Scale transforms. Hierarchy Delete stays the
 * actor-removal control.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useState } from 'react';
import {
  axisInputs,
  buttonByText,
  cleanupMounted,
  fieldControl,
  fieldRow,
  mount,
  setValue,
} from './helpers/reactTestUtils.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { OwnedMapInspector } from '../editor/ownedMap/OwnedMapInspector.jsx';
import { PrefabSocketInspector } from '../editor/prefabs/PrefabSocketInspector.jsx';
import { PrefabHealthPanel } from '../editor/prefabs/PrefabHealthPanel.jsx';
import { PrefabPlayerPanel } from '../editor/prefabs/PrefabPlayerPanel.jsx';
import { createDefaultWeaponBlock, PISTOL_FIRE_SOUND_ID } from '../prefabs/weaponPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createDefaultPlayerBlock } from '../prefabs/playerPrefab.js';

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: {
      assets: [
        { id: PISTOL_FIRE_SOUND_ID, kind: 'audio', name: 'Pistol Shot' },
        { id: 'aud_reload', kind: 'audio', name: 'Reload Click' },
        { id: 'mat_hitdecal_bullet_01', kind: 'material', name: 'Bullet hole' },
      ],
    },
  }),
}));

vi.mock('../io/animationsClient.js', () => ({
  listAnimations: async () => ({ index: { animations: [{ id: 'anim_fire', name: 'Fire Clip' }] } }),
}));

vi.mock('../io/charactersClient.js', () => ({
  listCharacters: async () => ({ index: { characters: [{ id: 'char_a', name: 'Hero' }] } }),
}));

const { PrefabWeaponPanel } = await import('../editor/prefabs/PrefabWeaponPanel.jsx');

afterEach(async () => {
  await cleanupMounted();
});

function actorSelectValue(container, label) {
  return fieldControl(container, label, 'select')?.value
    ?? fieldRow(container, label)?.querySelector('select')?.value
    ?? '';
}

describe('prefab and owned-map inspector chrome', () => {
  it('shows Location / Rotation / Scale on a selected owned-map actor and has no Delete selected', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Map');
    const actor = session.placePrimitive('box');
    const { container } = await mount(h(OwnedMapInspector, {
      session,
      world: session.world,
      selectedActorIds: session.selectedActorIds,
      showActorList: false,
    }));
    expect(buttonByText(container, 'Delete selected')).toBeNull();
    expect(container.textContent).toContain('Location');
    expect(container.textContent).toContain('Rotation');
    expect(container.textContent).toContain('Scale');
    const location = axisInputs(container, 'Location');
    expect(location).toHaveLength(3);
    await setValue(location[0], 40);
    expect(session.world.getActor(actor.id).transform.position.x).toBe(40);
    session.undo();
    expect(session.world.getActor(actor.id).transform.position.x).toBe(0);
  });

  it('edits a socket with Location / Rotation / Scale', async () => {
    let latest = {
      id: 'sock_grip',
      name: 'Grip',
      position: { x: 1, y: 2, z: 3 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    function Harness() {
      const [socket, setSocket] = useState(latest);
      return h(PrefabSocketInspector, {
        socket,
        onChange: (next) => {
          latest = next;
          setSocket(next);
        },
      });
    }
    const { container } = await mount(h(Harness));
    expect(container.textContent).toContain('Grip socket');
    await setValue(axisInputs(container, 'Location')[1], 8);
    expect(latest.position.y).toBe(8);
    expect(latest.position.x).toBe(1);
  });

  it('picks a Character Prefab socket bone and warns when that bone is missing', async () => {
    let latest = {
      id: 'sock_hand',
      name: 'Hand',
      bone: 'GoneBone',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    function Harness() {
      const [socket, setSocket] = useState(latest);
      return h(PrefabSocketInspector, {
        socket,
        showBonePicker: true,
        boneNames: ['RightHand', 'LeftHand'],
        onChange: (next) => {
          latest = next;
          setSocket(next);
        },
      });
    }
    const { container } = await mount(h(Harness));
    expect(container.textContent).toContain('Bone “GoneBone” is not on this character mesh');
    const select = container.querySelector('select');
    await act(async () => {
      select.value = 'RightHand';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(latest.bone).toBe('RightHand');
    expect(container.textContent).not.toContain('is not on this character mesh');
  });

  it('assigns weapon sounds, animations, and hit decals through asset pickers', async () => {
    let weapon = createDefaultWeaponBlock();
    function Harness() {
      const [draft, setDraft] = useState(weapon);
      return h(PrefabWeaponPanel, {
        weapon: draft,
        onChange: (next) => {
          weapon = next;
          setDraft(next);
        },
      });
    }
    const { container } = await mount(h(Harness));
    await act(async () => { await Promise.resolve(); });
    expect(actorSelectValue(container, 'Fire sound')).toBe(PISTOL_FIRE_SOUND_ID);
    expect(fieldControl(container, 'Fire rate', 'input')?.className).toContain('bb-input--scrub');
    expect(fieldRow(container, 'Muzzle flash')).toBeTruthy();
    expect(fieldControl(container, 'Flash light color', 'input')?.getAttribute('aria-label')).toBe('Flash light color');
    expect(fieldControl(container, 'Flash light brightness', 'input')).toBeTruthy();
    expect(fieldControl(container, 'Flash light range', 'input')).toBeTruthy();
    await setValue(fieldControl(container, 'Fire sound', 'select'), 'aud_reload');
    expect(weapon.fireSoundId).toBe('aud_reload');
    await setValue(fieldControl(container, 'Fire animation', 'select'), 'anim_fire');
    expect(weapon.fireAnimationId).toBe('anim_fire');
    await setValue(fieldControl(container, 'Hit decal', 'select'), 'none');
    expect(weapon.hitDecalMaterialId).toBe('none');
    await setValue(fieldControl(container, 'Damage', 'input'), 25);
    expect(weapon.damage).toBe(25);
  });

  it('keeps Enabled and Health, using a scrub number', async () => {
    const health = createDefaultHealthBlock({ health: 100 });
    let latest = health;
    const { container } = await mount(h(PrefabHealthPanel, {
      health,
      onChange: (next) => { latest = next; },
    }));
    expect(fieldControl(container, 'Enabled', 'input')?.checked).toBe(true);
    expect(fieldControl(container, 'Health', 'input')?.className).toContain('bb-input--scrub');
    await setValue(fieldControl(container, 'Health', 'input'), 80);
    expect(latest.health).toBe(80);
    expect(buttonByText(container, 'Remove Health')).toBeFalsy();
  });

  it('keeps Player asset pickers and edits weapon attachment with Location / Rotation / Scale', async () => {
    let player = createDefaultPlayerBlock();
    function Harness() {
      const [draft, setDraft] = useState(player);
      return h(PrefabPlayerPanel, {
        player: draft,
        controllers: [{ id: 'controller_firstPerson', name: 'First Person', kind: 'controller' }],
        weapons: [{ id: 'prefab_weapon_pistol', name: 'Pistol', kind: 'prefab' }],
        onChange: (next) => {
          player = next;
          setDraft(next);
        },
        onRemove: () => {},
      });
    }
    const { container } = await mount(h(Harness));
    await act(async () => { await Promise.resolve(); });
    expect(fieldRow(container, 'Controller')).toBeTruthy();
    expect(fieldRow(container, 'Character')).toBeTruthy();
    expect(fieldRow(container, 'Starting Weapon')).toBeTruthy();
    expect(container.textContent).not.toContain('Position X');
    await setValue(axisInputs(container, 'Location')[0], 14);
    expect(player.weaponAttach.position.x).toBe(14);
    expect(buttonByText(container, 'Remove Player')).toBeTruthy();
  });

  it('commits one Weapon, Health, or Player numeric edit on blur', async () => {
    let weapon = createDefaultWeaponBlock();
    const weaponCommits = [];
    function WeaponHarness() {
      const [draft, setDraft] = useState(weapon);
      return h(PrefabWeaponPanel, {
        weapon: draft,
        onChange: (next) => {
          weapon = next;
          setDraft(next);
        },
        onGestureStart: () => {},
        onCommit: (next) => {
          if (next) {
            weapon = next;
            setDraft(next);
          }
          weaponCommits.push(weapon.damage);
        },
      });
    }
    const weaponMount = await mount(h(WeaponHarness));
    const damage = fieldControl(weaponMount.container, 'Damage', 'input');
    await act(async () => { damage.focus(); });
    await setValue(damage, 3);
    await setValue(damage, 30);
    expect(weapon.damage).toBe(30);
    expect(weaponCommits).toEqual([]);
    await act(async () => { damage.blur(); });
    expect(weaponCommits).toEqual([30]);

    let health = createDefaultHealthBlock({ health: 100 });
    const healthCommits = [];
    function HealthHarness() {
      const [draft, setDraft] = useState(health);
      return h(PrefabHealthPanel, {
        health: draft,
        onChange: (next) => {
          health = next;
          setDraft(next);
        },
        onGestureStart: () => {},
        onCommit: (next) => {
          if (next) {
            health = next;
            setDraft(next);
          }
          healthCommits.push(health.health);
        },
      });
    }
    const healthMount = await mount(h(HealthHarness));
    const healthInput = fieldControl(healthMount.container, 'Health', 'input');
    await act(async () => { healthInput.focus(); });
    await setValue(healthInput, 8);
    await setValue(healthInput, 80);
    expect(healthCommits).toEqual([]);
    await act(async () => { healthInput.blur(); });
    expect(healthCommits).toEqual([80]);

    let player = createDefaultPlayerBlock();
    const playerCommits = [];
    function PlayerHarness() {
      const [draft, setDraft] = useState(player);
      return h(PrefabPlayerPanel, {
        player: draft,
        controllers: [{ id: 'controller_firstPerson', name: 'First Person', kind: 'controller' }],
        weapons: [{ id: 'prefab_weapon_pistol', name: 'Pistol', kind: 'prefab' }],
        onChange: (next) => {
          player = next;
          setDraft(next);
        },
        onGestureStart: () => {},
        onCommit: (next) => {
          if (next) {
            player = next;
            setDraft(next);
          }
          playerCommits.push(player.weaponAttach.position.x);
        },
        onRemove: () => {},
      });
    }
    const playerMount = await mount(h(PlayerHarness));
    await act(async () => { await Promise.resolve(); });
    const locationX = axisInputs(playerMount.container, 'Location')[0];
    await act(async () => { locationX.focus(); });
    await setValue(locationX, 2);
    await setValue(locationX, 24);
    expect(player.weaponAttach.position.x).toBe(24);
    expect(playerCommits).toEqual([]);
    await act(async () => { locationX.blur(); });
    expect(playerCommits).toEqual([24]);
  });
});
