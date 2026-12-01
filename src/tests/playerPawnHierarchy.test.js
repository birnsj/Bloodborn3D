import { describe, expect, it } from 'vitest';
import {
  addCollisionShape,
  addPawnSocket,
  canReparentPawnNode,
  createDefaultPlayerPawnHierarchy,
  duplicatePawnNode,
  listCollisionShapes,
  listPawnChildren,
  normalizePlayerPawnHierarchy,
  placePawnNode,
  primaryCollisionCapsule,
  removePawnNode,
  updatePawnNode,
} from '../characters/playerPawnHierarchy.js';
import { createCharacterDoc, normalizeCharacter } from '../characters/characterSchema.js';
import { resolvePlaySettings } from '../runtime/play/createPlayController.js';

describe('playerPawnHierarchy', () => {
  it('always includes builtin sockets and a default body capsule', () => {
    const h = createDefaultPlayerPawnHierarchy();
    expect(h.nodes.map((n) => n.id)).toEqual([
      'root', 'collision', 'mesh', 'boom', 'camera', 'attachments', 'collision_body',
    ]);
    const body = h.nodes.find((n) => n.id === 'collision_body');
    expect(body?.kind).toBe('collision');
    expect(body?.shape).toBe('capsule');
    expect(body?.height).toBe(160);
    expect(body?.radius).toBe(30);
  });

  it('adds and removes custom sockets under attachments', () => {
    let h = addPawnSocket(null, { name: 'Weapon', parentId: 'attachments' });
    const sock = h.nodes.find((n) => n.kind === 'socket');
    expect(sock?.parentId).toBe('attachments');
    expect(sock?.name).toBe('Weapon');
    h = updatePawnNode(h, sock.id, { position: { x: 10, y: 20, z: 0 } });
    expect(h.nodes.find((n) => n.id === sock.id).position).toEqual({ x: 10, y: 20, z: 0 });
    h = removePawnNode(h, sock.id);
    expect(h.nodes.some((n) => n.id === sock.id)).toBe(false);
  });

  it('adds editable collision shapes under Collision', () => {
    let h = createDefaultPlayerPawnHierarchy();
    h = addCollisionShape(h, { shape: 'sphere', radius: 40 });
    const shapes = listCollisionShapes(h);
    expect(shapes.length).toBe(2);
    const sphere = shapes.find((s) => s.shape === 'sphere');
    expect(sphere?.parentId).toBe('collision');
    expect(sphere?.radius).toBe(40);
    h = updatePawnNode(h, sphere.id, { shape: 'box', width: 80, height: 120, depth: 50 });
    const box = h.nodes.find((n) => n.id === sphere.id);
    expect(box.shape).toBe('box');
    expect(box.width).toBe(80);
    expect(primaryCollisionCapsule(h).height).toBe(160);
  });

  it('seeds a default capsule when collision shapes are missing', () => {
    const h = normalizePlayerPawnHierarchy({
      nodes: [{ id: 'mesh', meshAssetId: 'mesh_hero' }],
    });
    expect(listCollisionShapes(h).length).toBe(1);
    expect(listCollisionShapes(h)[0].shape).toBe('capsule');
  });

  it('refuses to delete builtin nodes', () => {
    const h = removePawnNode(createDefaultPlayerPawnHierarchy(), 'mesh');
    expect(h.nodes.some((n) => n.id === 'mesh')).toBe(true);
    expect(h.nodes.some((n) => n.id === 'collision')).toBe(true);
  });

  it('duplicates custom sockets and blocks invalid reparent', () => {
    let h = addPawnSocket(null, { name: 'Weapon', parentId: 'attachments' });
    const sock = h.nodes.find((n) => n.kind === 'socket');
    const { hierarchy: duped, newRootId } = duplicatePawnNode(h, sock.id);
    expect(newRootId).toBeTruthy();
    expect(duped.nodes.filter((n) => n.kind === 'socket').length).toBe(2);
    expect(canReparentPawnNode(duped, sock.id, sock.id)).toBe(false);
    expect(canReparentPawnNode(duped, sock.id, 'camera')).toBe(false);
    expect(canReparentPawnNode(duped, sock.id, 'mesh')).toBe(true);
    h = updatePawnNode(duped, sock.id, { parentId: 'mesh' });
    expect(h.nodes.find((n) => n.id === sock.id).parentId).toBe('mesh');
  });

  it('places sockets via into / before / after', () => {
    let h = addPawnSocket(null, { name: 'A', parentId: 'attachments' });
    h = addPawnSocket(h, { name: 'B', parentId: 'attachments' });
    const a = h.nodes.find((n) => n.name === 'A');
    const b = h.nodes.find((n) => n.name === 'B');
    h = placePawnNode(h, a.id, { targetId: 'mesh', edge: 'into' });
    expect(h.nodes.find((n) => n.id === a.id).parentId).toBe('mesh');
    h = placePawnNode(h, a.id, { targetId: b.id, edge: 'before' });
    expect(h.nodes.find((n) => n.id === a.id).parentId).toBe('attachments');
    const kids = listPawnChildren(h, 'attachments').map((n) => n.id);
    expect(kids.indexOf(a.id)).toBeLessThan(kids.indexOf(b.id));
    expect(placePawnNode(h, a.id, { targetId: 'camera', edge: 'into' })
      .nodes.find((n) => n.id === a.id).parentId).toBe('attachments');
  });
});

describe('character play + spawn resolve', () => {
  it('stores play and pawn on character docs', () => {
    const doc = createCharacterDoc({
      id: 'c1',
      name: 'Hero',
      meshAssetId: 'm1',
      play: { controller: 'thirdPerson', moveSpeed: 300 },
    });
    expect(doc.play.controller).toBe('thirdPerson');
    expect(doc.play.moveSpeed).toBe(300);
    expect(doc.pawn.nodes.some((n) => n.id === 'boom')).toBe(true);
    expect(doc.pawn.nodes.some((n) => n.kind === 'collision')).toBe(true);
    expect(normalizeCharacter(doc).play.controller).toBe('thirdPerson');
  });

  it('prefers character play over world.play when bound', () => {
    const settings = resolvePlaySettings(
      { play: { controller: 'firstPerson', moveSpeed: 450 } },
      { eyeHeight: 175, moveSpeed: 500, characterId: 'c1' },
      {
        play: { controller: 'isometric', moveSpeed: 220, firstPerson: { eyeHeight: 150 } },
      },
    );
    expect(settings.controller).toBe('isometric');
    expect(settings.moveSpeed).toBe(220);
    expect(settings.firstPerson.eyeHeight).toBe(150);
  });

  it('keeps world + spawn fallbacks when no character', () => {
    const settings = resolvePlaySettings(
      { play: {} },
      { eyeHeight: 175, moveSpeed: 500 },
      null,
    );
    expect(settings.firstPerson.eyeHeight).toBe(175);
    expect(settings.moveSpeed).toBe(500);
  });
});

describe('normalizePlayerPawnHierarchy round-trip', () => {
  it('preserves custom meshAssetId on mesh slot', () => {
    const h = normalizePlayerPawnHierarchy({
      nodes: [{ id: 'mesh', meshAssetId: 'mesh_hero' }],
    });
    expect(h.nodes.find((n) => n.id === 'mesh').meshAssetId).toBe('mesh_hero');
  });
});
