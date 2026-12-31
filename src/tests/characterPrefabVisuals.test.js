import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';
import { createCharacterPrefabMeshActor } from '../characters/characterPrefabMesh.js';
import { createParticleEmitterActor } from '../editor/particleEmitterFactory.js';
import { prefabFromWorld } from '../characters/characterPrefab.js';
import { createPrefabSocket } from '../prefabs/prefabSockets.js';
import { createCharacterPrefabVisuals } from '../runtime/play/characterPrefabVisuals.js';
import { createCharacterMapVisuals } from '../editor/characters/characterMapVisuals.js';
import { hideCharacterPrefabMeshes } from '../runtime/play/characterPrefabHierarchy.js';
import { extractAssetReferences } from '../assets/assetDependencies.js';

function parentedPrefab() {
  const world = new World({ name: 'Guard', schemaVersion: 2 });
  const parent = createCharacterPrefabMeshActor({ skeletal: false, name: 'Pack' });
  parent.transform.position = { x: 100, y: 0, z: 0 };
  const child = createCharacterPrefabMeshActor({
    skeletal: true,
    name: 'Pad',
    parentId: parent.id,
  });
  child.transform.position = { x: 0, y: 50, z: 0 };
  const fx = createParticleEmitterActor({
    name: 'Flame',
    particleAssetId: 'fx_a',
    position: { x: 0, y: 10, z: 0 },
  });
  world.addActor(parent);
  world.addActor(child);
  world.addActor(fx);
  const socket = createPrefabSocket({
    name: 'Grip',
    parentId: parent.id,
    position: { x: 0, y: 20, z: 0 },
  });
  return prefabFromWorld(world, {
    id: 'prefab_char_a',
    name: 'Guard',
    sockets: [socket],
  });
}

describe('character Prefab visuals', () => {
  it('nests child actors and sockets under their parents in Play', async () => {
    const definition = parentedPrefab();
    const visuals = createCharacterPrefabVisuals();
    await visuals.sync({
      definition,
      assetResolver: {},
    });
    const nodes = [];
    visuals.root.traverse((obj) => {
      if (obj.userData?.bbCharacterPrefabNode) nodes.push(obj);
    });
    const parentNode = nodes.find((node) => node.children.some((child) => child.userData?.bbCharacterPrefabNode));
    const childNode = nodes.find((node) => node.userData.bbCharacterPrefabMesh && node.parent === parentNode);
    const socketNode = nodes.find((node) => node.userData.bbCharacterPrefabSocket);
    expect(parentNode.parent).toBe(visuals.root);
    expect(childNode.parent).toBe(parentNode);
    expect(socketNode.parent).toBe(parentNode);
    visuals.root.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    childNode.getWorldPosition(worldPos);
    expect(worldPos.x).toBeCloseTo(1);
    expect(worldPos.y).toBeCloseTo(0.5);
    visuals.dispose();
  });

  it('nests Character Prefab preview actors the same way', async () => {
    const definition = parentedPrefab();
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    for (const actor of definition.actors) {
      world.addActor(Actor.fromJSON(actor, createComponentFromJSON));
    }
    const visuals = createCharacterMapVisuals();
    await visuals.sync({ world, sockets: definition.sockets });
    const parent = definition.actors.find((actor) => actor.name === 'Pack');
    const child = definition.actors.find((actor) => actor.name === 'Pad');
    const parentNode = visuals.root.getObjectByName(parent.id);
    const childNode = visuals.root.getObjectByName(child.id);
    expect(childNode.parent).toBe(parentNode);
    visuals.root.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    childNode.getWorldPosition(worldPos);
    expect(worldPos.x).toBeCloseTo(1);
    expect(worldPos.y).toBeCloseTo(0.5);
    visuals.dispose();
  });

  it('hides additional meshes in first person and leaves FX visible', async () => {
    const definition = parentedPrefab();
    const visuals = createCharacterPrefabVisuals();
    await visuals.sync({ definition, assetResolver: {} });
    hideCharacterPrefabMeshes(visuals.root);
    const nodes = [];
    visuals.root.traverse((obj) => {
      if (obj.userData?.bbCharacterPrefabNode) nodes.push(obj);
    });
    expect(nodes.filter((node) => node.userData.bbCharacterPrefabMesh).every((node) => node.visible === false)).toBe(true);
    expect(nodes.find((node) => node.userData.bbCharacterPrefabFx).visible).toBe(true);
    visuals.dispose();
  });

  it('nests a mesh parented to a socket under that socket', async () => {
    const definition = parentedPrefab();
    const pad = definition.actors.find((actor) => actor.name === 'Pad');
    pad.parentId = definition.sockets[0].id;
    pad.transform = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
    const visuals = createCharacterPrefabVisuals();
    await visuals.sync({ definition, assetResolver: {} });
    const nodes = [];
    visuals.root.traverse((obj) => {
      if (obj.userData?.bbCharacterPrefabNode) nodes.push(obj);
    });
    const socketNode = nodes.find((node) => node.userData.bbCharacterPrefabSocket);
    const padNode = nodes.find((node) => (
      node.userData.bbCharacterPrefabMesh && node.parent === socketNode
    ));
    expect(socketNode).toBeTruthy();
    expect(padNode).toBeTruthy();
    visuals.dispose();
  });

  it('keeps a mesh under a bone-bound socket', async () => {
    const definition = parentedPrefab();
    definition.sockets[0].bone = 'RightHand';
    const pad = definition.actors.find((actor) => actor.name === 'Pad');
    pad.parentId = definition.sockets[0].id;
    pad.transform = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
    const visuals = createCharacterPrefabVisuals();
    const mesh = new THREE.Group();
    const bone = new THREE.Bone();
    bone.name = 'RightHand';
    mesh.add(bone);
    await visuals.sync({ definition, assetResolver: {}, characterMesh: mesh });
    const socketNode = visuals.root.children.find((node) => node.userData?.bbCharacterPrefabSocket)
      || [...visuals.root.children].flatMap((node) => node.children)
        .find((node) => node.userData?.bbCharacterPrefabSocket);
    const padNode = socketNode?.children.find((node) => node.userData?.bbCharacterPrefabMesh);
    expect(socketNode?.userData.bbBoneBound).toBe(true);
    expect(padNode).toBeTruthy();
    visuals.dispose();
  });

  it('tracks Character Prefab mesh asset ids', () => {
    const definition = parentedPrefab();
    definition.actors[0].components[0].assetId = 'mesh_pack';
    const refs = extractAssetReferences(definition, { ownerId: 'char_a', ownerKind: 'character' });
    expect(refs.some((ref) => ref.targetId === 'mesh_pack' && ref.key === 'assetId')).toBe(true);
  });
});
