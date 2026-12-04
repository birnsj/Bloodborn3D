/**
 * Sky scene drawn behind the level (Part D).
 *
 * Draw order for one frame, in the same render target as the level:
 *   1. the level's authored background (sky image, colour, ...)
 *   2. the sky scene (distant props on their own scene and camera)
 *   3. depth cleared, so the level draws on top of the sky scene
 *
 * The sky scene is either simple content added to the backdrop's own scene (spike), or a
 * whole SceneView scene loaded from a sky level file (`setSkyScene`). Either way it has its
 * own scene graph, so it never touches the level scene. Post-processing and the non-composer
 * path both call `draw()` so the order is the same with effects on or off.
 *
 * Runtime adapter only: no React, no editor imports.
 */

import * as THREE from 'three';
import { Pass } from 'postprocessing';

/** Far plane for the sky camera; sky content sits well beyond the level's distances. */
const SKY_FAR = 20000;

export class SkySceneBackdrop {
  constructor() {
    /** The scene drawn in step 2. Points at the sky scene when one is set, else the own scene. */
    this._ownScene = new THREE.Scene();
    this.scene = this._ownScene;
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, SKY_FAR);
    this._backgroundScene = new THREE.Scene();
    /** @type {THREE.Object3D|null} Spike content, added to the own scene. */
    this.content = null;
    /** @type {THREE.Scene|null} A sky view's scene, drawn instead of the own scene. */
    this._skyScene = null;
    this._onSkySceneRelease = null;
    /** 0 = infinite distance (camera position ignored). 1 = moves with the player. */
    this.parallaxScale = 0;
    this._enabled = false;
    /** True only while a frame is being drawn with the backdrop on. */
    this.drawing = false;
    this._authoredBackground = null;
  }

  /** The backdrop is used only when it has content or a sky scene. */
  get active() {
    return this._enabled && (Boolean(this.content) || Boolean(this._skyScene));
  }

  setEnabled(on) {
    this._enabled = Boolean(on);
  }

  setParallaxScale(value) {
    this.parallaxScale = Number.isFinite(value) ? Math.max(0, value) : 0;
  }

  /** Replace the spike content. The old content is removed and its GPU resources freed. */
  setContent(object3D) {
    this._releaseSkyScene();
    this._clearContent();
    this.content = object3D || null;
    if (this.content) this._ownScene.add(this.content);
    this._enabled = Boolean(this.content);
  }

  /**
   * Draw a whole scene (a sky view's scene) instead of the own scene. `onRelease` runs when
   * this scene is replaced or cleared, so its owner can dispose it. Passing null clears it.
   */
  setSkyScene(scene, onRelease = null) {
    this._releaseSkyScene();
    this._clearContent();
    this._skyScene = scene || null;
    this._onSkySceneRelease = this._skyScene ? onRelease : null;
    this.scene = this._skyScene || this._ownScene;
    this._enabled = Boolean(this._skyScene);
  }

  /**
   * Called by the viewport before a frame is drawn with the backdrop.
   * `authoredBackground` is the level's background, drawn as step 1 of the backdrop.
   */
  begin(authoredBackground) {
    this.drawing = this.active;
    this._authoredBackground = authoredBackground || null;
  }

  end() {
    this.drawing = false;
    this._authoredBackground = null;
  }

  /**
   * Draw steps 1 and 2 into the current render target. The caller clears colour and
   * depth before this, and clears depth after it (step 3).
   */
  draw(renderer, mainCamera, mainScene) {
    if (this._authoredBackground) {
      const bg = this._backgroundScene;
      bg.background = this._authoredBackground;
      bg.backgroundIntensity = mainScene?.backgroundIntensity ?? 1;
      bg.backgroundBlurriness = mainScene?.backgroundBlurriness ?? 0;
      if (mainScene?.backgroundRotation) bg.backgroundRotation.copy(mainScene.backgroundRotation);
      renderer.render(bg, mainCamera);
    }
    this._syncCamera(mainCamera);
    this._renderSkyScene(renderer);
  }

  /**
   * A sky view's own background and fog belong to the level, not the sky: the authored
   * background is drawn in step 1 and the level's fog must not wash out distant sky props.
   * Both are cleared only for this render, then restored.
   */
  _renderSkyScene(renderer) {
    const scene = this.scene;
    const prevBackground = scene.background;
    const prevFog = scene.fog;
    scene.background = null;
    scene.fog = null;
    try {
      renderer.render(scene, this.camera);
    } finally {
      scene.background = prevBackground;
      scene.fog = prevFog;
    }
  }

  _syncCamera(main) {
    // Rotation follows the player; position is scaled so parallax 0 means infinite distance.
    this.camera.quaternion.copy(main.quaternion);
    this.camera.position.copy(main.position).multiplyScalar(this.parallaxScale);
    if (main.isPerspectiveCamera) {
      this.camera.fov = main.fov;
      this.camera.aspect = main.aspect;
      this.camera.near = main.near;
      this.camera.updateProjectionMatrix();
    }
  }

  _clearContent() {
    if (this.content) {
      this._ownScene.remove(this.content);
      disposeObjectTree(this.content);
    }
    this.content = null;
  }

  _releaseSkyScene() {
    const release = this._onSkySceneRelease;
    this._skyScene = null;
    this._onSkySceneRelease = null;
    this.scene = this._ownScene;
    release?.();
  }

  dispose() {
    this._releaseSkyScene();
    this._clearContent();
    this._enabled = false;
  }
}

/**
 * Composer pass that puts the backdrop in front of the composer's input buffer, then
 * stops the level's RenderPass from clearing it or drawing the background over it.
 * Only the first pass of the frame may do this; it is inserted before the RenderPass.
 */
export class SkySceneBackdropPass extends Pass {
  /**
   * @param {{ backdrop: SkySceneBackdrop, renderPass: any, mainScene: THREE.Scene }} options
   */
  constructor({ backdrop, renderPass, mainScene }) {
    super('SkySceneBackdropPass');
    this.needsSwap = false;
    this.backdrop = backdrop;
    this.renderPass = renderPass;
    this.levelScene = mainScene;
    /** Camera for the current frame. Named away from Pass.mainCamera, whose setter is a no-op. */
    this.viewCamera = null;
  }

  render(renderer, inputBuffer) {
    const on = this.backdrop.drawing && Boolean(this.viewCamera);
    if (this.renderPass) {
      this.renderPass.ignoreBackground = on;
      if (this.renderPass.clearPass) this.renderPass.clearPass.enabled = !on;
    }
    if (!on) return;

    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.clear(true, true, false);
    this.backdrop.draw(renderer, this.viewCamera, this.levelScene);
    renderer.clearDepth();
  }
}

function disposeObjectTree(root) {
  root.traverse((node) => {
    node.geometry?.dispose?.();
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of mats) {
      if (!m) continue;
      for (const key of Object.keys(m)) {
        const v = m[key];
        if (v && v.isTexture) v.dispose?.();
      }
      m.dispose?.();
    }
  });
}
