// @vitest-environment jsdom
/**
 * Light 2D icons: a bulb sprite per light, tinted by the light colour, kept at the same size on screen
 * as the camera moves. Editor-only and hidden with the light helpers.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createLightIconSprite,
  createLensflareIconSprite,
  LIGHT_ICON_SIZE_PX,
  sizeLightIcons,
} from '../runtime/sceneView/lightIcons.js';
import { screenPxToWorld } from '../runtime/sceneView/screenSize.js';
import { DEFAULT_EDITOR_SETTINGS, LIGHT_ICON_SIZE_RANGE, clampEditorSettings } from '../editor/editorSettingsPrefs.js';
import { applyEditorViewportLook } from '../editor/viewport/viewportRuntimeBridge.js';
import { SceneView } from '../runtime/SceneView.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// jsdom has no 2D canvas; a no-op context is enough to build the icon texture.
beforeAll(() => {
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    beginPath() {},
    arc() {},
    fill() {},
    fillRect() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);
});
describe('light 2D icons', () => {
  it('builds a sprite tinted by the light colour and marked editor-only', () => {
    const sprite = createLightIconSprite(new THREE.Color('#ff8800'));
    expect(sprite).not.toBeNull();
    expect(sprite.isSprite).toBe(true);
    expect(sprite.userData.bbLightIcon).toBe(true);
    expect(sprite.userData.bbLightIconKind).toBe('bulb');
    expect(sprite.userData.editorOnly).toBe(true);
    // Depth-tested so walls hide it; never writes depth.
    expect(sprite.material.depthTest).toBe(true);
    expect(sprite.material.depthWrite).toBe(false);
    expect(sprite.material.color.getHexString()).toBe('ff8800');
  });

  it('builds a distinct starburst sprite for lensflare lights', () => {
    const sprite = createLensflareIconSprite(new THREE.Color('#88aaff'));
    expect(sprite).not.toBeNull();
    expect(sprite.userData.bbLightIcon).toBe(true);
    expect(sprite.userData.bbLightIconKind).toBe('lensflare');
    expect(sprite.userData.editorOnly).toBe(true);
    expect(sprite.material.color.getHexString()).toBe('88aaff');
    expect(sprite.material.map).not.toBe(createLightIconSprite(new THREE.Color('#ffffff')).material.map);
  });

  it('keeps the icon the same size on screen as the camera moves away', () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    const holder = new THREE.Group();
    const gizmo = new THREE.Group();
    const sprite = createLightIconSprite(new THREE.Color('#ffffff'));
    gizmo.add(sprite);
    holder.add(gizmo);
    holder.updateMatrixWorld(true);

    camera.position.set(0, 0, 10);
    camera.updateMatrixWorld(true);
    sizeLightIcons(holder, camera);
    const near = sprite.scale.x;
    expect(near).toBeCloseTo(screenPxToWorld(camera, new THREE.Vector3(), LIGHT_ICON_SIZE_PX), 6);

    camera.position.set(0, 0, 40);
    camera.updateMatrixWorld(true);
    sizeLightIcons(holder, camera);
    expect(sprite.scale.x).toBeCloseTo(near * 4, 6);
  });

  it('draws at the size chosen with the toolbar slider', () => {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    camera.position.set(0, 0, 10);
    camera.updateMatrixWorld(true);
    const holder = new THREE.Group();
    const gizmo = new THREE.Group();
    const sprite = createLightIconSprite(new THREE.Color('#ffffff'));
    gizmo.add(sprite);
    holder.add(gizmo);
    holder.updateMatrixWorld(true);

    sizeLightIcons(holder, camera, LIGHT_ICON_SIZE_PX);
    const normal = sprite.scale.x;
    sizeLightIcons(holder, camera, LIGHT_ICON_SIZE_PX * 2);
    expect(sprite.scale.x).toBeCloseTo(normal * 2, 6);
  });

  it('clamps the saved icon size and passes it to the runtime', () => {
    expect(DEFAULT_EDITOR_SETTINGS.lightIconSize).toBe(LIGHT_ICON_SIZE_PX);
    expect(clampEditorSettings({ lightIconSize: 500 }).lightIconSize).toBe(LIGHT_ICON_SIZE_RANGE.max);
    expect(clampEditorSettings({ lightIconSize: 1 }).lightIconSize).toBe(LIGHT_ICON_SIZE_RANGE.min);
    expect(clampEditorSettings({ lightIconSize: 'x' }).lightIconSize).toBe(LIGHT_ICON_SIZE_PX);

    const setLightIconSize = vi.fn();
    applyEditorViewportLook({ setLightIconSize }, { lightIconSize: 40 });
    expect(setLightIconSize).toHaveBeenCalledWith(40);

    const view = { lightIconSizePx: undefined };
    SceneView.prototype.setLightIconSize.call(view, 40);
    expect(view.lightIconSizePx).toBe(40);
    SceneView.prototype.setLightIconSize.call(view, Number.NaN);
    expect(view.lightIconSizePx).toBe(40);
  });

  it('is wired into the light gizmo and the per-pane render loop', () => {
    const light = readFileSync(join(root, 'runtime/sceneView/lightEnvironmentVisuals.js'), 'utf8');
    expect(light).toContain('createLensflareIconSprite(color)');
    expect(light).toContain('createLightIconSprite(color)');
    expect(light).toContain('comp.lensflareEnabled');
    const rendering = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    expect(rendering.match(/sizeLightIcons\(this\.root, /g)?.length).toBe(2);
  });
});
