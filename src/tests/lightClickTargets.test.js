/**
 * Light click targets: a screen-sized, invisible sphere lets a light be selected from a few pixels
 * away, not only from its tiny marker. It is used for select and the right-click menu, never for
 * placement, measure or drops, and it stays off while the pane Show → Lights flag hides the light helpers.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PickingMethods } from '../runtime/sceneView/picking.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function buildScene({ gizmoVisible = true } = {}) {
  const scene = new THREE.Group();
  const gizmo = new THREE.Group();
  gizmo.visible = gizmoVisible;
  gizmo.userData.actorId = 'light';
  // Same shape as the real light gizmo: a 0.1 m marker plus the invisible pick target.
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), new THREE.MeshBasicMaterial());
  marker.userData = { pickable: true, actorId: 'light', editorOnly: true };
  const proxy = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
  proxy.visible = false;
  proxy.userData = { lightPickProxy: true, pickable: true, actorId: 'light', editorOnly: true };
  gizmo.add(marker, proxy);
  scene.add(gizmo);
  scene.updateMatrixWorld(true);
  return { scene, gizmo, marker, proxy };
}

function pickerFor(scene, camera) {
  const actor = { id: 'light', tags: [], components: [], getComponent: () => null };
  const fake = Object.create(PickingMethods.prototype);
  fake.root = scene;
  fake._actorMeshes = new Map([['light', { actor }]]);
  fake._isActorEditorVisible = () => true;
  fake._isActorEditorLocked = () => false;
  // Ray from the camera through a point `offsetM` meters off the light's centre, on screen.
  fake.getRaycaster = () => {
    const r = new THREE.Raycaster();
    const target = new THREE.Vector3(fake.offsetM, 0, 0);
    r.set(camera.position, target.sub(camera.position).normalize());
    return r;
  };
  return { fake, pick: (offsetM, options) => {
    fake.offsetM = offsetM;
    return fake.pickWorldHits(0, 0, camera, options);
  } };
}

describe('light click targets', () => {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
  camera.position.set(0, 0, 10);
  camera.updateMatrixWorld(true);

  it('selects a light from a few pixels away, where the marker alone would miss', () => {
    // 10 m away, 50 deg fov: 14 px is about 0.16 m, so 0.13 m off-centre is inside the target but
    // outside the 0.1 m marker.
    const { scene } = buildScene();
    const { pick } = pickerFor(scene, camera);
    const hits = pick(0.13, { includeLightTargets: true });
    expect(hits[0]?.actorId).toBe('light');
  });

  it('misses the light when no light target is requested (placement, measure, drops)', () => {
    const { scene } = buildScene();
    const { pick } = pickerFor(scene, camera);
    expect(pick(0.13, {})).toHaveLength(0);
  });

  it('is not pickable while the light helpers are hidden', () => {
    const { scene } = buildScene({ gizmoVisible: false });
    const { pick } = pickerFor(scene, camera);
    expect(pick(0.13, { includeLightTargets: true })).toHaveLength(0);
  });

  it('keeps the target the same on-screen size at a farther distance', () => {
    const { scene, proxy } = buildScene();
    const { pick } = pickerFor(scene, camera);
    pick(0, { includeLightTargets: true });
    const near = proxy.scale.x;
    camera.position.set(0, 0, 40);
    camera.updateMatrixWorld(true);
    pick(0, { includeLightTargets: true });
    expect(proxy.scale.x).toBeGreaterThan(near * 3.5);
    camera.position.set(0, 0, 10);
    camera.updateMatrixWorld(true);
  });

  it('grows the click target when the toolbar icon size is raised', () => {
    const { scene, proxy } = buildScene();
    const { fake, pick } = pickerFor(scene, camera);
    pick(0, { includeLightTargets: true });
    const normal = proxy.scale.x;
    fake.lightIconSizePx = 56;
    pick(0, { includeLightTargets: true });
    expect(proxy.scale.x).toBeCloseTo(normal * 2, 6);
    // A smaller icon never shrinks the target below the 14 px minimum.
    fake.lightIconSizePx = 12;
    pick(0, { includeLightTargets: true });
    expect(proxy.scale.x).toBeCloseTo(normal, 6);
  });

  it('clicks pass through a light range sphere to the object behind it', () => {
    // A 2 m range sphere (pickThrough) in front of a wall 5 m behind it: the click must reach the wall.
    const scene = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial());
    wall.position.set(0, 0, -5);
    wall.userData = { pickable: true, actorId: 'wall' };
    const range = new THREE.Mesh(new THREE.SphereGeometry(2, 16, 12), new THREE.MeshBasicMaterial({ wireframe: true }));
    range.userData = { pickable: true, pickThrough: true, actorId: 'light', editorOnly: true };
    scene.add(wall, range);
    scene.updateMatrixWorld(true);
    const actors = {
      wall: { id: 'wall', tags: [], components: [], getComponent: () => null },
      light: { id: 'light', tags: [], components: [], getComponent: () => null },
    };
    const fake = Object.create(PickingMethods.prototype);
    fake.root = scene;
    fake._actorMeshes = new Map(Object.entries(actors).map(([id, actor]) => [id, { actor }]));
    fake._isActorEditorVisible = () => true;
    fake._isActorEditorLocked = () => false;
    fake.getRaycaster = () => {
      const r = new THREE.Raycaster();
      r.set(camera.position, new THREE.Vector3(0, 0, -1));
      return r;
    };
    const hits = fake.pickWorldHits(0, 0, camera);
    expect(hits[0]?.actorId).toBe('wall');
  });

  it('is wired in: the light gizmo adds it, select and the right-click menu request it', () => {
    const light = readFileSync(join(root, 'runtime/sceneView/lightEnvironmentVisuals.js'), 'utf8');
    expect(light).toContain('pickProxy.userData.lightPickProxy = true');
    const picking = readFileSync(join(root, 'runtime/sceneView/picking.js'), 'utf8');
    expect(picking).toContain('includeLightTargets: true');
    expect(picking).toContain('bbLensflare');
    expect(picking).toContain('resolveActorIdFromWorldHits');
    const prefer = readFileSync(join(root, 'runtime/sceneView/actorPickPreference.js'), 'utf8');
    expect(prefer).toContain('lightPickProxy');
    const menu = readFileSync(join(root, 'editor/viewport/viewportContextMenu.js'), 'utf8');
    expect(menu).toContain('includeLightTargets: true');
    expect(menu).toContain('resolveActorIdFromWorldHits');
    // RMB uses shared hit preference (not pickActorId); left-click prefers lightPickProxy via that helper.
    expect(menu).not.toContain('pickActorId');
    const createLight = readFileSync(join(root, 'runtime/createThreeLight.js'), 'utf8');
    expect(createLight).toContain('flare.userData.pickable = false');
  });

  it('skips pickable chrome without actorId so geometry behind still selects', () => {
    const scene = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial());
    wall.position.set(0, 0, -5);
    wall.userData = { pickable: true, actorId: 'wall' };
    const blocker = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial());
    blocker.position.set(0, 0, -1);
    blocker.userData = { pickable: true }; // no actorId — used to null selection
    scene.add(blocker, wall);
    scene.updateMatrixWorld(true);
    const fake = Object.create(PickingMethods.prototype);
    fake.root = scene;
    fake._actorMeshes = new Map([
      ['wall', { actor: { id: 'wall', tags: [], components: [], getComponent: () => null } }],
    ]);
    fake._isActorEditorVisible = () => true;
    fake._isActorEditorLocked = () => false;
    fake.getRaycaster = () => {
      const r = new THREE.Raycaster();
      r.set(camera.position, new THREE.Vector3(0, 0, -1));
      return r;
    };
    expect(fake.pickActorId(0, 0, camera)).toBe('wall');
  });

  it('prefers a light pick proxy over a closer wall along the same ray', () => {
    // Room lights sit behind ceilings/walls from the camera; icons and lensflare glows still invite
    // the click, so select must take the proxy even when a brush is nearer.
    const scene = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial());
    wall.position.set(0, 0, -3);
    wall.userData = { pickable: true, actorId: 'wall' };
    const gizmo = new THREE.Group();
    gizmo.position.set(0, 0, -8);
    const proxy = new THREE.Mesh(
      new THREE.SphereGeometry(1, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.visible = false;
    proxy.userData = { lightPickProxy: true, pickable: true, actorId: 'light', editorOnly: true };
    gizmo.add(proxy);
    scene.add(wall, gizmo);
    scene.updateMatrixWorld(true);
    const actors = {
      wall: { id: 'wall', tags: [], components: [], getComponent: () => null },
      light: { id: 'light', tags: [], components: [], getComponent: () => null },
    };
    const fake = Object.create(PickingMethods.prototype);
    fake.root = scene;
    fake._actorMeshes = new Map(Object.entries(actors).map(([id, actor]) => [id, { actor }]));
    fake._isActorEditorVisible = () => true;
    fake._isActorEditorLocked = () => false;
    fake.lightIconSizePx = 28;
    fake.getRaycaster = (nx, ny, cam) => {
      const r = new THREE.Raycaster();
      r.setFromCamera(new THREE.Vector2(nx, ny), cam);
      return r;
    };
    fake._pointer = new THREE.Vector2();
    fake._raycaster = new THREE.Raycaster();
    const hits = fake.pickWorldHits(0, 0, camera, { includeLightTargets: true });
    expect(hits[0]?.actorId).toBe('wall');
    expect(hits.some((h) => h.lightPickProxy && h.actorId === 'light')).toBe(true);
    expect(fake.pickActorId(0, 0, camera)).toBe('light');
  });
});
