import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  bindCharacterPrefabSocketsToBones,
  findCharacterBone,
  listCharacterBoneNames,
  updateCharacterPrefabBoneBinds,
} from '../runtime/play/characterPrefabBoneBind.js';
import { createCharacterPrefabVisuals } from '../runtime/play/characterPrefabVisuals.js';
import { createPrefabSocket } from '../prefabs/prefabSockets.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { prefabFromWorld, characterPrefabEditState } from '../characters/characterPrefab.js';
import { World } from '../core/World.js';
import { createCharacterPrefabMeshActor } from '../characters/characterPrefabMesh.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';

function meshyLikeHand({ y = 100 } = {}) {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.scale.setScalar(0.01);
  const bone = new THREE.Bone();
  bone.name = 'RightHand';
  bone.position.set(20, y, 0);
  armature.add(bone);
  root.add(armature);
  root.updateMatrixWorld(true);
  return { root, bone };
}

function socketNode(id = 'sock_hand') {
  const node = new THREE.Group();
  node.name = id;
  node.userData.bbCharacterPrefabSocket = true;
  node.userData.bbCharacterPrefabNode = true;
  return node;
}

describe('character Prefab bone bind', () => {
  it('lists body bones and keeps a missing assignment', () => {
    const { root } = meshyLikeHand();
    expect(listCharacterBoneNames(root)).toEqual(['RightHand']);
    expect(findCharacterBone(root, 'RightHand')?.name).toBe('RightHand');
    const def = normalizePrefabDefinition({
      id: 'prefab_char_bone',
      name: 'Guard',
      actors: [],
      sockets: [{ id: 'sock_hand', name: 'Hand', bone: 'GoneBone' }],
    });
    expect(def.sockets[0].bone).toBe('GoneBone');
  });

  it('follows an animated hand and ignores Armature 0.01 scale', () => {
    const prefabRoot = new THREE.Group();
    const socket = createPrefabSocket({
      id: 'sock_hand',
      name: 'Hand',
      bone: 'RightHand',
      position: { x: 0, y: 10, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    });
    const node = socketNode();
    prefabRoot.add(node);
    const { root, bone } = meshyLikeHand();
    bindCharacterPrefabSocketsToBones({
      prefabRoot,
      characterMesh: root,
      sockets: [socket],
    });
    prefabRoot.updateMatrixWorld(true);
    const world = new THREE.Vector3();
    const scale = new THREE.Vector3();
    node.getWorldPosition(world);
    node.getWorldScale(scale);
    expect(world.x).toBeCloseTo(0.2);
    expect(world.y).toBeCloseTo(1.1);
    expect(scale.x).toBeCloseTo(1);
    expect(scale.y).toBeCloseTo(1);

    bone.position.y = 150;
    root.updateMatrixWorld(true);
    updateCharacterPrefabBoneBinds(prefabRoot, root);
    prefabRoot.updateMatrixWorld(true);
    node.getWorldPosition(world);
    node.getWorldScale(scale);
    expect(world.y).toBeCloseTo(1.6);
    expect(scale.x).toBeCloseTo(1);
  });

  it('keeps a missing bone on the socket and reports it', () => {
    const prefabRoot = new THREE.Group();
    const socket = createPrefabSocket({
      id: 'sock_hand',
      name: 'Hand',
      bone: 'GoneBone',
    });
    prefabRoot.add(socketNode());
    const { missing } = bindCharacterPrefabSocketsToBones({
      prefabRoot,
      characterMesh: meshyLikeHand().root,
      sockets: [socket],
    });
    expect(missing).toEqual([{ socketId: 'sock_hand', bone: 'GoneBone' }]);
    expect(prefabRoot.getObjectByName('sock_hand').userData.bbMissingBone).toBe('GoneBone');
    expect(socket.bone).toBe('GoneBone');
  });

  it('saves, reopens, and undoes a bone assignment', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    const mesh = createCharacterPrefabMeshActor({ skeletal: false, name: 'Gun' });
    world.addActor(mesh);
    const socket = createPrefabSocket({
      id: 'sock_hand',
      name: 'Hand',
      bone: 'RightHand',
    });
    mesh.parentId = socket.id;
    const prefab = prefabFromWorld(world, {
      id: 'prefab_char_bone',
      name: 'Guard',
      sockets: [socket],
    });
    expect(prefab.schemaVersion).toBe(4);
    expect(prefab.sockets[0].bone).toBe('RightHand');
    const loaded = characterPrefabEditState(prefab, 'Guard');
    expect(loaded.sockets[0].bone).toBe('RightHand');

    const session = createOwnedMapSession();
    session.loadEmpty('Guard');
    session.commitSockets([socket]);
    session.commitSockets([{ ...socket, bone: 'LeftHand' }]);
    expect(session.world.sockets[0].bone).toBe('LeftHand');
    session.undo();
    expect(session.world.sockets[0].bone).toBe('RightHand');
    session.redo();
    expect(session.world.sockets[0].bone).toBe('LeftHand');
  });

  it('binds Play visuals to the body hand', async () => {
    const socket = createPrefabSocket({
      id: 'sock_hand',
      name: 'Hand',
      bone: 'RightHand',
    });
    const definition = normalizePrefabDefinition({
      id: 'prefab_char_bone',
      name: 'Guard',
      actors: [],
      sockets: [socket],
    });
    const visuals = createCharacterPrefabVisuals();
    const { root } = meshyLikeHand();
    await visuals.sync({
      definition,
      assetResolver: {},
      characterMesh: root,
    });
    visuals.root.updateMatrixWorld(true);
    const node = visuals.root.getObjectByName('sock_hand');
    const world = new THREE.Vector3();
    node.getWorldPosition(world);
    expect(world.x).toBeCloseTo(0.2);
    expect(world.y).toBeCloseTo(1);
    visuals.dispose();
  });
});
