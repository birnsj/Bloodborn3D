import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  attachEquippedWeaponVisuals,
  FIRST_PERSON_WEAPON_LAYER,
} from '../runtime/play/equippedWeaponVisuals.js';
import { drawFirstPersonWeaponOverlay } from '../runtime/play/firstPersonWeaponOverlay.js';

function makeRenderer() {
  return {
    autoClear: true,
    toneMapping: THREE.NoToneMapping,
    toneMappingExposure: 1,
    shadowMap: { autoUpdate: true, needsUpdate: true },
    clearDepth: vi.fn(),
    render: vi.fn(),
  };
}

describe('first-person weapon overlay', () => {
  it('clears world depth and draws the camera hold without disabling weapon depth tests', async () => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x112233);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 100);
    scene.add(camera);
    const light = new THREE.DirectionalLight(0xffffff, 1);
    scene.add(light);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    scene.add(wall);

    const attached = await attachEquippedWeaponVisuals({
      camera,
      definition: {
        name: 'Overlay',
        actors: [{
          id: 'tpl_overlay',
          name: 'Overlay',
          transform: {
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
          },
          components: [{
            id: 'comp_overlay',
            type: 'PrimitiveMesh',
            primitive: 'box',
            width: 4,
            height: 4,
            depth: 4,
            collidable: false,
            collisionType: 'none',
          }],
        }],
        rootTemplateIds: ['tpl_overlay'],
      },
    });

    const renderer = makeRenderer();
    const drew = drawFirstPersonWeaponOverlay({
      renderer,
      scene,
      camera,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.2,
    });

    expect(drew).toBe(true);
    expect(renderer.clearDepth).toHaveBeenCalledTimes(1);
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(renderer.render.mock.calls[0][1]).toBe(camera);
    expect(renderer.autoClear).toBe(true);
    expect(renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(scene.background.getHex()).toBe(0x112233);
    expect(camera.layers.mask).toBe(1);
    expect(light.layers.mask).toBe(1);
    expect(wall.layers.mask).toBe(1);
    expect(attached.hold.layers.mask).toBe(1 << FIRST_PERSON_WEAPON_LAYER);

    let depthTestOff = false;
    attached.hold.traverse((obj) => {
      if (!obj.isMesh) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      if (materials.some((mat) => mat && mat.depthTest === false)) depthTestOff = true;
    });
    expect(depthTestOff).toBe(false);

    attached.dispose();
  });

  it('skips cameras that have no weapon hold, including third-person and isometric views', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const renderer = makeRenderer();
    expect(drawFirstPersonWeaponOverlay({ renderer, scene, camera })).toBe(false);
    expect(renderer.clearDepth).not.toHaveBeenCalled();
    expect(renderer.render).not.toHaveBeenCalled();

    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 100);
    const hold = new THREE.Group();
    hold.name = 'PlayerPawn.weaponHold';
    ortho.add(hold);
    expect(drawFirstPersonWeaponOverlay({ renderer, scene, camera: ortho })).toBe(false);
  });

  it('redraws a visible editor gizmo after the weapon overlay', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    scene.add(camera);
    const gizmoRoot = new THREE.Group();
    gizmoRoot.visible = true;
    scene.add(gizmoRoot);
    const world = new THREE.Group();
    scene.add(world);
    const hold = new THREE.Group();
    hold.name = 'PlayerPawn.weaponHold';
    camera.add(hold);

    const renderer = makeRenderer();
    drawFirstPersonWeaponOverlay({ renderer, scene, camera, gizmoRoot });
    expect(renderer.render).toHaveBeenCalledTimes(2);
    expect(world.visible).toBe(true);
    expect(gizmoRoot.visible).toBe(true);
  });
});
