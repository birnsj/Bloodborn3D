/**
 * Inner scrolling cloud sphere. Drawn after the sky image and before sky-scene
 * buildings. Runtime adapter only: no React, no editor imports.
 */

import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED } from '../../skybox/SkyboxDefinition.js';
import { skyCloudPoleFadeGlsl } from './skyCloudPoleFade.js';

/** Far enough to sit behind typical sky-scene props, inside the sky camera far plane. */
export const SKY_CLOUD_RADIUS = 800;

/**
 * Sphere unwrap is 2:1. Horizontal repeat keeps cloud pixels near square. It is a
 * whole number so the two edges of the map meet at the wrap. A 2:1 sky map uses 1, 1.
 */
export function skyCloudTextureRepeat(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!(w > 0) || !(h > 0)) return { x: 1, y: 1 };
  return { x: Math.max(1, Math.round((2 * h) / w)), y: 1 };
}

function applyCloudTextureMapping(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const repeat = skyCloudTextureRepeat(tex.image?.width, tex.image?.height);
  tex.repeat.set(repeat.x, repeat.y);
  tex.needsUpdate = true;
}

export class SkyCloudSphere {
  constructor() {
    this.scene = new THREE.Scene();
    this.geometry = new THREE.SphereGeometry(SKY_CLOUD_RADIUS, 48, 32);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: true,
      side: THREE.BackSide,
      fog: false,
    });
    this.material.customProgramCacheKey = () => 'sky-cloud-pole-fade';
    this.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>\n${skyCloudPoleFadeGlsl()}`,
      );
    };
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'SkyCloudSphere';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.userData.skyClouds = true;
    this.scene.add(this.mesh);
    this.texture = null;
    this.textureAssetId = null;
    this.scrollSpeed = DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED;
    this.offsetEu = 0;
    this._loadToken = 0;
    /** `{ url, textureAssetId }` while a load is in flight, else null. */
    this._pending = null;
    this._loader = new THREE.TextureLoader();
  }

  get visible() {
    return Boolean(this.mesh.visible && this.material.map && this.material.opacity > 0);
  }

  setOpacity(value) {
    const n = Number(value);
    this.material.opacity = Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
    this.material.needsUpdate = true;
  }

  setScrollSpeed(value) {
    const n = Number(value);
    this.scrollSpeed = Number.isFinite(n) ? Math.max(0, n) : DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED;
  }

  setOffsetEu(value) {
    const n = Number(value);
    this.offsetEu = Number.isFinite(n) ? n : 0;
    this.mesh.position.y = toMeters(this.offsetEu);
  }

  setYawDegrees(value) {
    const n = Number(value);
    this.mesh.rotation.y = THREE.MathUtils.degToRad(Number.isFinite(n) ? n : 0);
  }

  setPerspectiveVisible(visible) {
    this.mesh.visible = Boolean(visible) && Boolean(this.material.map);
  }

  /**
   * Load a cloud texture by URL. Passing null clears the clouds.
   * A late load after a newer request is dropped.
   */
  setTextureUrl(url, textureAssetId = null) {
    // The same request again (every world sync) lets the load in flight finish.
    if (url && this._pending?.url === url && this._pending.textureAssetId === textureAssetId) return;
    this._pending = null;
    const token = ++this._loadToken;
    if (!url) {
      this._releaseTexture();
      this.textureAssetId = null;
      this.mesh.visible = false;
      return;
    }
    if (this.textureAssetId === textureAssetId && this.texture) {
      this.mesh.visible = this.material.opacity > 0;
      return;
    }
    this._releaseTexture();
    this.textureAssetId = textureAssetId;
    this.mesh.visible = false;
    this._pending = { url, textureAssetId };
    this._loader.load(
      url,
      (tex) => {
        if (token !== this._loadToken) {
          tex.dispose();
          return;
        }
        this._pending = null;
        applyCloudTextureMapping(tex);
        this.texture = tex;
        this.material.map = tex;
        this.material.needsUpdate = true;
        this.mesh.visible = this.material.opacity > 0;
      },
      undefined,
      () => {
        if (token !== this._loadToken) return;
        this._pending = null;
        this.mesh.visible = false;
      },
    );
  }

  /** Use an already loaded texture (tests). Does not take ownership of a shared map. */
  setTexture(texture, textureAssetId = null) {
    this._pending = null;
    this._loadToken += 1;
    this._releaseTexture();
    this.texture = texture || null;
    this.textureAssetId = textureAssetId;
    this.material.map = this.texture;
    this.material.needsUpdate = true;
    if (this.texture) applyCloudTextureMapping(this.texture);
    this.mesh.visible = Boolean(this.texture) && this.material.opacity > 0;
  }

  tick(dt) {
    if (!this.texture || !this.visible) return;
    const step = Number(dt);
    if (!Number.isFinite(step) || step <= 0 || this.scrollSpeed <= 0) return;
    this.texture.offset.x = (this.texture.offset.x + this.scrollSpeed * step) % 1;
  }

  _releaseTexture() {
    if (this.texture) {
      this.texture.dispose?.();
    }
    this.texture = null;
    this.material.map = null;
  }

  dispose() {
    this._pending = null;
    this._loadToken += 1;
    this._releaseTexture();
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
