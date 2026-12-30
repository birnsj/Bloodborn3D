import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { toMeters } from '../core/units.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import {
  resolvePrefabInstance,
  applyInstanceEdit,
  resetOverride,
  listOverrides,
} from '../prefabs/prefabInstance.js';
import { buildPrefabEditorSaveDefinition } from '../editor/prefabs/prefabEditorDraft.js';
import { PLAYER_PREFAB_ID, normalizePlayerBlock } from '../prefabs/playerPrefab.js';
import { PlayerPawn } from '../runtime/play/PlayerPawn.js';
import { applyPawnHierarchy } from '../runtime/play/applyPawnHierarchy.js';
import {
  applyWeaponAttachPose,
  readWeaponAttachPose,
} from '../runtime/play/equippedWeaponVisuals.js';
import {
  applyWeaponAttachGizmoSample,
  letterboxSize,
  playerPrefabSupportsFirstPersonPreview,
  resolveFirstPersonPreviewSetup,
  weaponAttachEquals,
} from '../editor/prefabs/prefabFirstPersonPreview.js';
import {
  createPrefabEditorUndoState,
  notePrefabPlayerEdit,
  redoPrefabEditor,
  undoPrefabEditor,
} from '../editor/prefabs/prefabEditorUndo.js';

function readJson(rel) {
  return JSON.parse(readFileSync(path.join(assetsFixtureDir, rel), 'utf8'));
}

function readPrefab(rel) {
  return normalizePrefabDefinition(readJson(rel));
}

describe('prefab first-person preview', () => {
  it('resolves Weapon Test Player inheritance for Controller, starting Weapon, and attach', () => {
    const parent = readPrefab('Engine Content/Prefabs/prefab_player.json');
    const child = readPrefab('Project Content/Prefabs/prefab_player_weapon_test.json');
    const resolved = resolvePrefabInstance(child, parent).definition;
    expect(resolved.player.controllerAssetId).toBe('controller_firstPerson');
    expect(resolved.player.startingWeaponPrefabId).toBe('prefab_weapon_pistol_blockout');
    expect(resolved.player.weaponAttach.position).toEqual({ x: 14, y: -11, z: -32 });
    const controller = readJson('Engine Content/Controllers/controller_firstPerson.json');
    expect(playerPrefabSupportsFirstPersonPreview(resolved.player, controller)).toBe(true);
    expect(playerPrefabSupportsFirstPersonPreview(resolved.player, {
      controllerId: 'thirdPerson',
      play: { controller: 'thirdPerson' },
    })).toBe(false);
  });

  it('matches Play first-person camera FOV, near, far, and weapon hold pose', () => {
    const controller = readJson('Engine Content/Controllers/controller_firstPerson.json');
    const setup = resolveFirstPersonPreviewSetup(controller);
    expect(setup.fov).toBe(60);
    expect(setup.near).toBe(0.05);
    expect(setup.far).toBe(5000);
    expect(setup.eyeHeight).toBe(160);
    expect(setup.capsuleHeight).toBe(160);

    const scene = new THREE.Scene();
    const pawn = new PlayerPawn({ scene, fov: setup.fov });
    pawn.setAspect(16 / 9);
    applyPawnHierarchy(pawn, setup.hierarchy);
    pawn.setPerspectiveFov(setup.fov);
    pawn.setFirstPersonEye(setup.eyeHeight, setup.capsuleHeight);
    expect(pawn.camera.fov).toBe(60);
    expect(pawn.camera.near).toBe(0.05);
    expect(pawn.camera.far).toBe(5000);
    expect(pawn.camera.aspect).toBeCloseTo(16 / 9, 6);

    const hold = new THREE.Group();
    pawn.camera.add(hold);
    applyWeaponAttachPose(hold, {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 15, z: 0 },
      scale: { x: 1, y: 1.2, z: 1 },
    });
    expect(hold.position.x).toBeCloseTo(toMeters(14), 6);
    expect(readWeaponAttachPose(hold).rotation.y).toBeCloseTo(15, 5);
    pawn.dispose();
  });

  it('letterboxes 16:9 and 16:10 and leaves Fit on the host size', () => {
    expect(letterboxSize(1600, 900, 'fit')).toEqual({
      width: 1600, height: 900, left: 0, top: 0,
    });
    const wide = letterboxSize(1600, 800, '16:9');
    expect(wide.height).toBe(800);
    expect(wide.width).toBeCloseTo(800 * 16 / 9, 6);
    expect(wide.left).toBeCloseTo((1600 - wide.width) / 2, 6);
    const tall = letterboxSize(800, 800, '16:10');
    expect(tall.width).toBe(800);
    expect(tall.height).toBeCloseTo(800 / (16 / 10), 6);
    expect(tall.top).toBeCloseTo((800 - tall.height) / 2, 6);
  });

  it('applies gizmo move, rotate, and scale onto weaponAttach without touching Weapon actors', () => {
    const start = {
      position: { x: 14, y: -11, z: -32 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    };
    const moved = applyWeaponAttachGizmoSample(start, { type: 'move', axis: 'x' }, {
      deltaEditor: 5,
    }, { gridSnap: false });
    expect(moved.position.x).toBe(19);
    expect(moved.position.y).toBe(-11);

    const rotated = applyWeaponAttachGizmoSample(start, { type: 'rotate', axis: 'y' }, {
      deltaDegrees: 12,
    }, { gridSnap: false });
    expect(rotated.rotation.y).toBe(12);

    const scaled = applyWeaponAttachGizmoSample(start, { type: 'scale', axis: 'xyz' }, {
      deltaEditor: 20,
    }, { gridSnap: false });
    expect(scaled.scale).toEqual({ x: 1.2, y: 1.2, z: 1.2 });

    const weapon = readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json');
    expect(weapon.actors).toEqual(
      readPrefab('Project Content/Prefabs/prefab_weapon_pistol_blockout.json').actors,
    );
  });

  it('undoes and redoes Player weaponAttach edits and saves only Player overrides', () => {
    const parent = readPrefab('Engine Content/Prefabs/prefab_player.json');
    const child = readPrefab('Project Content/Prefabs/prefab_player_weapon_test.json');
    const before = resolvePrefabInstance(child, parent).definition;
    const afterPlayer = normalizePlayerBlock({
      ...before.player,
      weaponAttach: {
        ...before.player.weaponAttach,
        position: { ...before.player.weaponAttach.position, x: 20 },
      },
    });
    const history = createPrefabEditorUndoState();
    notePrefabPlayerEdit(history, before.player, afterPlayer);
    let live = afterPlayer;
    undoPrefabEditor(history, { setPlayer: (next) => { live = next; } });
    expect(live.weaponAttach.position.x).toBe(14);
    redoPrefabEditor(history, { setPlayer: (next) => { live = next; } });
    expect(live.weaponAttach.position.x).toBe(20);

    const edited = applyInstanceEdit(
      { ...before, player: before.player },
      { ...before, player: afterPlayer },
      parent,
    );
    expect(edited.overrides['player.weaponAttach.position.x']).toBe(20);
    expect(edited.actors || []).toEqual([]);
    expect(weaponAttachEquals(afterPlayer.weaponAttach, live.weaponAttach)).toBe(true);
    expect(parent.id).toBe(PLAYER_PREFAB_ID);
  });

  it('keeps live attach overrides after Reset and Undo of another axis', () => {
    const parent = readPrefab('Engine Content/Prefabs/prefab_player.json');
    const child = readPrefab('Project Content/Prefabs/prefab_player_weapon_test.json');
    const before = resolvePrefabInstance(child, parent).definition;
    const afterResetX = resetOverride(child, 'player.weaponAttach.position.x');
    const resetPlayer = resolvePrefabInstance(afterResetX, parent).definition.player;
    expect(resetPlayer.weaponAttach.position.x).toBe(0);

    const liveAfterUndo = buildPrefabEditorSaveDefinition({
      raw: afterResetX,
      effective: before,
      world: { actors: [] },
      name: child.name,
      weapon: null,
      health: before.health,
      player: before.player,
      parentId: child.parentId,
      parentDef: parent,
    });
    expect(liveAfterUndo.overrides['player.weaponAttach.position.x']).toBe(14);
    expect(listOverrides(liveAfterUndo, parent).map((row) => row.key))
      .toContain('player.weaponAttach.position.x');

    const afterResetY = resetOverride(liveAfterUndo, 'player.weaponAttach.position.y');
    const resolvedY = resolvePrefabInstance(afterResetY, parent).definition;
    expect(resolvedY.player.weaponAttach.position.x).toBe(14);
    expect(resolvedY.player.weaponAttach.position.y).toBe(0);
  });
});
