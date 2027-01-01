import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  keepNpcSkinnedMeshesVisible,
  pickNpcAlongCameraRay,
  seatNpcMeshFeetOnOrigin,
} from '../runtime/play/npcPlaySystem.js';

describe('npcPlaySystem helpers', () => {
  it('pickNpcAlongCameraRay returns the nearest standing AABB hit', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);

    const near = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    near.position.set(0, 1, 2);
    near.updateMatrixWorld(true);

    const far = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    far.position.set(0, 1, -2);
    far.updateMatrixWorld(true);

    const pick = pickNpcAlongCameraRay(
      [
        { actorId: 'far', root: far, ragdolled: false },
        { actorId: 'near', root: near, ragdolled: false },
        { actorId: 'limp', root: near, ragdolled: true },
      ],
      camera,
    );
    expect(pick?.actorId).toBe('near');
    expect(pick.distance).toBeGreaterThan(0);
    expect(pick.point.z).toBeGreaterThan(2);
    expect(pick.normal.z).toBeGreaterThan(0.5);
  });

  it('pickNpcAlongCameraRay returns null when nothing is hit', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    const off = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5));
    off.position.set(10, 1, 0);
    off.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay(
      [{ actorId: 'a', root: off, ragdolled: false }],
      camera,
    )).toBeNull();
  });

  it('pickNpcAlongCameraRay ignores parked muzzle particles and weapon meshes', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);

    const pawn = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.7, 0.4));
    body.position.set(0, 0.85, 2);
    pawn.add(body);

    const attachments = new THREE.Group();
    attachments.name = 'character-prefab';
    const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.2));
    weapon.position.set(0.4, 1.1, 2.6);
    weapon.userData.bbEquippedWeaponVisual = true;
    attachments.add(weapon);
    const parked = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    parked.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -9999, 0], 3));
    attachments.add(parked);
    pawn.add(attachments);
    pawn.updateMatrixWorld(true);

    const inflated = new THREE.Box3().setFromObject(pawn);
    expect(inflated.min.y).toBeLessThan(-1000);

    const npc = { actorId: 'armed', root: pawn, hitRoot: body, ragdolled: false };
    const onBody = pickNpcAlongCameraRay([npc], camera, 20);
    expect(onBody?.actorId).toBe('armed');
    expect(onBody.distance).toBeLessThan(4);

    camera.position.set(8, 1, 5);
    camera.lookAt(8, 1, 0);
    camera.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay([npc], camera, 20)).toBeNull();

    const otherFx = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    otherFx.geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([40, -9999, -40, -20, -9999, 12], 3),
    );
    attachments.add(otherFx);
    pawn.updateMatrixWorld(true);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay([npc], camera, 20)?.actorId).toBe('armed');
    camera.position.set(8, 1, 5);
    camera.lookAt(8, 1, 0);
    camera.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay([npc], camera, 20)).toBeNull();
  });

  it('pickNpcAlongCameraRay returns the nearest overlapping character mesh', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);

    const near = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    near.position.set(0, 1, 1.2);
    near.updateMatrixWorld(true);
    const far = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    far.position.set(0.15, 1, 0.4);
    far.updateMatrixWorld(true);

    const pick = pickNpcAlongCameraRay(
      [
        { actorId: 'far', root: far, hitRoot: far, ragdolled: false },
        { actorId: 'near', root: near, hitRoot: near, ragdolled: false },
      ],
      camera,
    );
    expect(pick?.actorId).toBe('near');
  });

  it('pickNpcAlongCameraRay follows a moved character mesh', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.7, 0.4));
    body.position.set(0, 0.85, 2);
    body.updateMatrixWorld(true);
    const npc = { actorId: 'walker', root: body, hitRoot: body, ragdolled: false };
    expect(pickNpcAlongCameraRay([npc], camera, 20)?.actorId).toBe('walker');
    body.position.set(6, 0.85, 2);
    body.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay([npc], camera, 20)).toBeNull();
  });

  it('pickNpcAlongCameraRay keeps Meshy armature scale from shrinking the character box', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);

    const armature = new THREE.Object3D();
    armature.scale.setScalar(0.01);
    const geometry = new THREE.BoxGeometry(0.8, 1.7, 0.4);
    geometry.translate(0, 0.85, 0);
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
    armature.add(mesh);
    const root = new THREE.Group();
    root.position.set(0, 0, 2);
    root.add(armature);
    root.updateMatrixWorld(true);

    geometry.computeBoundingBox();
    const scaledHeight = (geometry.boundingBox.max.y - geometry.boundingBox.min.y)
      * mesh.matrixWorld.getMaxScaleOnAxis();
    expect(scaledHeight).toBeLessThan(0.05);
    expect(pickNpcAlongCameraRay(
      [{ actorId: 'meshy', root, hitRoot: root, ragdolled: false }],
      camera,
      20,
    )?.actorId).toBe('meshy');
  });

  it('pickNpcAlongCameraRay ignores a hit beyond the shot range', () => {
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 1, 5);
    camera.lookAt(0, 1, 0);
    camera.updateMatrixWorld(true);
    const near = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1));
    near.position.set(0, 1, 2);
    near.updateMatrixWorld(true);
    expect(pickNpcAlongCameraRay(
      [{ actorId: 'near', root: near, ragdolled: false }],
      camera,
      1,
    )).toBeNull();
    expect(pickNpcAlongCameraRay(
      [{ actorId: 'near', root: near, ragdolled: false }],
      camera,
      20,
    )?.actorId).toBe('near');
  });

  it('seatNpcMeshFeetOnOrigin puts feet on the origin', () => {
    // Tiny mesh so height ratio forces a rescale to targetHeightM.
    const root = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.2));
    root.geometry.translate(0, 0.2, 0); // y 0..0.4
    seatNpcMeshFeetOnOrigin(root, 1.7);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    expect(box.min.y).toBeCloseTo(0, 3);
    expect(box.max.y - box.min.y).toBeCloseTo(1.7, 2);
  });

  it('keepNpcSkinnedMeshesVisible keeps a ragdoll drawn after the body leaves the spawn sphere', () => {
    // Matches the Play character: meter bind geometry under a 0.01 armature.
    // Frustum culling scales that sphere by the armature, so the bound shrinks
    // to about a centimeter at the spawn feet while the skinned body stays human-sized.
    const armature = new THREE.Object3D();
    armature.scale.setScalar(0.01);
    const geometry = new THREE.BoxGeometry(0.8, 1.7, 0.2);
    geometry.translate(0, 0.85, 0);
    geometry.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
    armature.add(mesh);
    const root = new THREE.Group();
    root.position.set(0, 0.2, -1.8);
    root.add(armature);
    root.updateMatrixWorld(true);

    const sphere = geometry.boundingSphere.clone().applyMatrix4(mesh.matrixWorld);
    const worldRadius = geometry.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis();
    // Body settled about 1.8 m from the spawn feet; the bind sphere stays at the feet.
    const corpse = new THREE.Vector3(0.3, 0.3, -3.6);
    expect(worldRadius).toBeLessThan(0.05);
    expect(sphere.center.distanceTo(corpse)).toBeGreaterThan(worldRadius);
    expect(mesh.frustumCulled).toBe(true);

    keepNpcSkinnedMeshesVisible(root);
    expect(mesh.frustumCulled).toBe(false);
  });
});

describe('playCombatHud module', () => {
  it('createPlayCombatHud is safe when document.createElement is missing', async () => {
    const { createPlayCombatHud } = await import('../runtime/play/playCombatHud.js');
    const hud = createPlayCombatHud({ parent: null, canvas: null });
    expect(hud.getForce()).toBeGreaterThan(0);
    expect(() => hud.dispose()).not.toThrow();
  });
});

describe('npcPlaySystem resetAll', () => {
  it('exposes resetAll on the play system API', async () => {
    const { createNpcPlaySystem } = await import('../runtime/play/npcPlaySystem.js');
    const sys = await createNpcPlaySystem({
      scene: { add() {} },
      world: { actors: [] },
      isCurrent: () => true,
    });
    expect(typeof sys.resetAll).toBe('function');
    expect(await sys.resetAll()).toBe(0);
    sys.dispose();
  });
});

describe('runtime ragdoll location', () => {
  it('editor meshy paths re-export runtime ragdoll', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const src = path.join(process.cwd(), 'src');
    const preview = fs.readFileSync(path.join(src, 'editor/meshy/previewRagdoll.js'), 'utf8');
    const template = fs.readFileSync(path.join(src, 'editor/meshy/ragdollHumanTemplate.js'), 'utf8');
    expect(preview).toContain("from '../../runtime/ragdoll/previewRagdoll.js'");
    expect(template).toContain("from '../../runtime/ragdoll/ragdollHumanTemplate.js'");
    expect(fs.existsSync(path.join(src, 'runtime/ragdoll/previewRagdoll.js'))).toBe(true);
  });
});
