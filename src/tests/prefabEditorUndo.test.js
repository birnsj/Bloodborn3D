import { describe, expect, it } from 'vitest';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import {
  createPrefabEditorUndoState,
  notePrefabHealthEdit,
  notePrefabMapEdit,
  notePrefabPlayerEdit,
  notePrefabWeaponEdit,
  prefabEditorCanRedo,
  prefabEditorCanUndo,
  redoPrefabEditor,
  resetPrefabEditorUndo,
  undoPrefabEditor,
} from '../editor/prefabs/prefabEditorUndo.js';
import { createDefaultWeaponBlock } from '../prefabs/weaponPrefab.js';
import { createDefaultHealthBlock } from '../prefabs/healthPrefab.js';
import { createDefaultPlayerBlock, normalizePlayerBlock } from '../prefabs/playerPrefab.js';
import {
  resetOverride,
  resolvePrefabInstance,
} from '../prefabs/prefabInstance.js';
import { buildPrefabEditorSaveDefinition } from '../editor/prefabs/prefabEditorDraft.js';

function applyUndo(history, live) {
  undoPrefabEditor(history, {
    undoMap: () => live.session?.undo(),
    setPlayer: (next) => { live.player = next; },
    setWeapon: (next) => { live.weapon = next; },
    setHealth: (next) => { live.health = next; },
    setSockets: (next) => { live.sockets = next; },
  });
}

function applyRedo(history, live) {
  redoPrefabEditor(history, {
    redoMap: () => live.session?.redo(),
    setPlayer: (next) => { live.player = next; },
    setWeapon: (next) => { live.weapon = next; },
    setHealth: (next) => { live.health = next; },
    setSockets: (next) => { live.sockets = next; },
  });
}

describe('prefab editor undo', () => {
  it('undoes Weapon, Health, and Player edits in chronological order', () => {
    const history = createPrefabEditorUndoState();
    const live = {
      weapon: createDefaultWeaponBlock({ damage: 25 }),
      health: createDefaultHealthBlock({ health: 100 }),
      player: normalizePlayerBlock({
        ...createDefaultPlayerBlock(),
        weaponAttach: {
          position: { x: 14, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        },
      }),
    };
    const saved = {
      weapon: structuredClone(live.weapon),
      health: structuredClone(live.health),
      player: structuredClone(live.player),
    };

    const weaponAfter = { ...live.weapon, damage: 30 };
    notePrefabWeaponEdit(history, live.weapon, weaponAfter);
    live.weapon = weaponAfter;

    const playerAfter = normalizePlayerBlock({
      ...live.player,
      weaponAttach: {
        ...live.player.weaponAttach,
        position: { ...live.player.weaponAttach.position, x: 24 },
      },
    });
    notePrefabPlayerEdit(history, live.player, playerAfter);
    live.player = playerAfter;

    const healthAfter = { ...live.health, health: 80 };
    notePrefabHealthEdit(history, live.health, healthAfter);
    live.health = healthAfter;

    expect(prefabEditorCanUndo(history)).toBe(true);
    applyUndo(history, live);
    expect(live.health.health).toBe(100);
    expect(live.player.weaponAttach.position.x).toBe(24);
    expect(live.weapon.damage).toBe(30);

    applyUndo(history, live);
    expect(live.player.weaponAttach.position.x).toBe(14);
    expect(live.weapon.damage).toBe(30);

    applyUndo(history, live);
    expect(live.weapon.damage).toBe(25);
    expect(live.weapon).toEqual(saved.weapon);
    expect(live.health).toEqual(saved.health);
    expect(live.player.weaponAttach.position.x).toBe(saved.player.weaponAttach.position.x);
    expect(prefabEditorCanUndo(history)).toBe(false);
    expect(prefabEditorCanRedo(history)).toBe(true);

    applyRedo(history, live);
    expect(live.weapon.damage).toBe(30);
    applyRedo(history, live);
    expect(live.player.weaponAttach.position.x).toBe(24);
    applyRedo(history, live);
    expect(live.health.health).toBe(80);
  });

  it('clears redo after a later Weapon edit and resets history on load', () => {
    const history = createPrefabEditorUndoState();
    const live = { weapon: createDefaultWeaponBlock({ damage: 25 }) };
    notePrefabWeaponEdit(history, live.weapon, { ...live.weapon, damage: 30 });
    live.weapon = { ...live.weapon, damage: 30 };
    applyUndo(history, live);
    expect(live.weapon.damage).toBe(25);
    notePrefabWeaponEdit(history, live.weapon, { ...live.weapon, damage: 40 });
    expect(prefabEditorCanRedo(history)).toBe(false);
    resetPrefabEditorUndo(history);
    expect(prefabEditorCanUndo(history)).toBe(false);
  });

  it('keeps inherited Weapon Reset undoable and restores the override row', () => {
    const parent = {
      id: 'prefab_weapon',
      name: 'Weapon',
      parentId: null,
      weapon: createDefaultWeaponBlock({ damage: 0 }),
    };
    const child = {
      id: 'prefab_weapon_pistol',
      name: 'Pistol',
      parentId: parent.id,
      overrides: { 'weapon.damage': 25 },
    };
    const before = resolvePrefabInstance(child, parent).definition;
    expect(before.weapon.damage).toBe(25);

    const afterReset = resetOverride(child, 'weapon.damage');
    const resetWeapon = resolvePrefabInstance(afterReset, parent).definition.weapon;
    expect(resetWeapon.damage).toBe(0);

    const history = createPrefabEditorUndoState();
    notePrefabWeaponEdit(history, before.weapon, resetWeapon);
    let liveWeapon = resetWeapon;
    undoPrefabEditor(history, { setWeapon: (next) => { liveWeapon = next; } });
    expect(liveWeapon.damage).toBe(25);

    const liveAfterUndo = buildPrefabEditorSaveDefinition({
      raw: afterReset,
      effective: before,
      world: { actors: [] },
      name: child.name,
      weapon: liveWeapon,
      health: null,
      player: null,
      parentId: child.parentId,
      parentDef: parent,
    });
    expect(liveAfterUndo.overrides['weapon.damage']).toBe(25);
  });

  it('replaces actors for Reset without clearing earlier map history or the saved fingerprint', () => {
    const session = createOwnedMapSession();
    session.loadActors([], 'Prefab', []);
    expect(session.snapshot().dirty).toBe(false);

    session.addFolder({ name: 'Grip' });
    expect(session.world.actors).toHaveLength(1);
    expect(session.snapshot().dirty).toBe(true);
    const afterFolder = session.world.actors.map((actor) => actor.toJSON());

    const resetActors = afterFolder.map((actor) => ({ ...actor, name: 'Reset Grip' }));
    expect(session.replaceActorsAndSockets(resetActors, [], 'Reset override')).toBe(true);
    expect(session.world.actors[0].name).toBe('Reset Grip');
    expect(session.snapshot().canUndo).toBe(true);

    session.undo();
    expect(session.world.actors[0].name).toBe('Grip');
    session.undo();
    expect(session.world.actors).toHaveLength(0);
    expect(session.snapshot().dirty).toBe(false);
  });

  it('keeps a later map edit after a Weapon edit when Reset does not reload actors', () => {
    const history = createPrefabEditorUndoState();
    const session = createOwnedMapSession();
    session.loadActors([], 'Prefab', []);
    session.addFolder({ name: 'Slide' });
    notePrefabMapEdit(history);

    const weapon = createDefaultWeaponBlock({ damage: 25 });
    const resetWeapon = { ...weapon, damage: 0 };
    notePrefabWeaponEdit(history, weapon, resetWeapon);

    const live = { session, weapon: resetWeapon };
    applyUndo(history, live);
    expect(live.weapon.damage).toBe(25);
    expect(session.world.actors).toHaveLength(1);

    applyUndo(history, live);
    expect(session.world.actors).toHaveLength(0);
  });
});
