/**
 * Screen-space reflections pass adapted from Three's SSRPass for the pmndrs
 * EffectComposer used by PostProcessingController.
 *
 * Selective mode marks Reflective + low-roughness meshes via `selects`.
 * Final composite blends SSR onto the composer input buffer so sky / prior
 * passes stay intact.
 */

import {
  AddEquation,
  Color,
  DepthTexture,
  HalfFloatType,
  MeshBasicMaterial,
  MeshNormalMaterial,
  NearestFilter,
  NoBlending,
  NormalBlending,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  ShaderMaterial,
  SrcAlphaFactor,
  UniformsUtils,
  UnsignedShortType,
  WebGLRenderTarget,
} from 'three';
import { Pass } from 'postprocessing';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { SSRDepthShader } from 'three/addons/shaders/SSRShader.js';
import { SSR_BLUR_SHADER as SSRBlurShader, SSR_SHADER as SSRShader } from './ssrShaders.js';

/** Reflectivity levels written to the mask (0 = off). Quantised so materials are shared. */
const MASK_LEVELS = 8;

/**
 * Reflectivity 0..1 from roughness: full strength up to half the gate, fading to 0 at the
 * gate, so a surface just inside the gate does not pop on and off.
 * @param {number} roughness
 * @param {number} gate SSR Max Roughness
 */
export function ssrReflectivity(roughness, gate) {
  const r = Number(roughness);
  const g = Number(gate);
  if (!Number.isFinite(r) || !Number.isFinite(g) || g <= 0 || r > g) return 0;
  const lo = g * 0.5;
  if (r <= lo) return 1;
  const t = (r - lo) / Math.max(1e-6, g - lo);
  return 1 - t * t * (3 - 2 * t);
}

export class SSRPass extends Pass {
  /**
   * @param {{
   *   scene: import('three').Scene,
   *   camera?: import('three').Camera|null,
   *   width?: number,
   *   height?: number,
   *   selects?: import('three').Object3D[]|null,
   *   bouncing?: boolean,
   * }} options
   */
  constructor({
    scene,
    camera = null,
    width = 512,
    height = 512,
    selects = null,
    bouncing = false,
  } = {}) {
    super('SSRPass');

    this.needsSwap = true;
    this.width = width;
    this.height = height;
    this.scene = scene;
    this.camera = camera;
    this.opacity = SSRShader.uniforms.opacity.value;
    this.maxDistance = SSRShader.uniforms.maxDistance.value;
    this.thickness = SSRShader.uniforms.thickness.value;
    this.blur = true;
    /** SSR Max Roughness; the controller keeps this in sync with the settings. */
    this.roughnessGate = 0.3;
    this._maskMaterials = new Map();
    this.output = SSRPass.OUTPUT.Default;
    this.tempColor = new Color();
    this.originalClearColor = new Color();
    this._resolutionScale = 1;
    this._selects = selects;
    this.selective = Array.isArray(this._selects);
    this._bouncing = bouncing;
    this._distanceAttenuation = SSRShader.defines.DISTANCE_ATTENUATION;
    this._fresnel = SSRShader.defines.FRESNEL;
    this._infiniteThick = SSRShader.defines.INFINITE_THICK;

    Object.defineProperty(this, 'selects', {
      get: () => this._selects,
      set: (val) => {
        if (this._selects === val) return;
        this._selects = val;
        const selective = Array.isArray(val);
        this.selective = selective;
        if (this.ssrMaterial) {
          this.ssrMaterial.defines.SELECTIVE = selective;
          this.ssrMaterial.needsUpdate = true;
        }
      },
    });

    Object.defineProperty(this, 'bouncing', {
      get: () => this._bouncing,
      set: (val) => {
        if (this._bouncing === val) return;
        this._bouncing = val;
        if (!this.ssrMaterial) return;
        this.ssrMaterial.uniforms.tDiffuse.value = val
          ? this.prevRenderTarget.texture
          : this.beautyRenderTarget.texture;
      },
    });

    Object.defineProperty(this, 'distanceAttenuation', {
      get: () => this._distanceAttenuation,
      set: (val) => {
        if (this._distanceAttenuation === val) return;
        this._distanceAttenuation = val;
        this.ssrMaterial.defines.DISTANCE_ATTENUATION = val;
        this.ssrMaterial.needsUpdate = true;
      },
    });

    Object.defineProperty(this, 'fresnel', {
      get: () => this._fresnel,
      set: (val) => {
        if (this._fresnel === val) return;
        this._fresnel = val;
        this.ssrMaterial.defines.FRESNEL = val;
        this.ssrMaterial.needsUpdate = true;
      },
    });

    Object.defineProperty(this, 'infiniteThick', {
      get: () => this._infiniteThick,
      set: (val) => {
        if (this._infiniteThick === val) return;
        this._infiniteThick = val;
        this.ssrMaterial.defines.INFINITE_THICK = val;
        this.ssrMaterial.needsUpdate = true;
      },
    });

    const depthTexture = new DepthTexture();
    depthTexture.type = UnsignedShortType;
    depthTexture.minFilter = NearestFilter;
    depthTexture.magFilter = NearestFilter;

    this.beautyRenderTarget = new WebGLRenderTarget(this.width, this.height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      type: HalfFloatType,
      depthTexture,
      depthBuffer: true,
    });

    this.prevRenderTarget = new WebGLRenderTarget(this.width, this.height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    });

    this.normalRenderTarget = new WebGLRenderTarget(this.width, this.height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      type: HalfFloatType,
    });

    this.metalnessRenderTarget = new WebGLRenderTarget(this.width, this.height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      type: HalfFloatType,
    });

    this.ssrRenderTarget = new WebGLRenderTarget(this.width, this.height, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    });
    this.blurRenderTarget = this.ssrRenderTarget.clone();
    this.blurRenderTarget2 = this.ssrRenderTarget.clone();

    this.ssrMaterial = new ShaderMaterial({
      defines: Object.assign({}, SSRShader.defines, {
        MAX_STEP: Math.sqrt(this.width * this.width + this.height * this.height),
        SELECTIVE: this.selective,
      }),
      uniforms: UniformsUtils.clone(SSRShader.uniforms),
      vertexShader: SSRShader.vertexShader,
      fragmentShader: SSRShader.fragmentShader,
      blending: NoBlending,
    });
    this.ssrMaterial.uniforms.tDiffuse.value = this._bouncing
      ? this.prevRenderTarget.texture
      : this.beautyRenderTarget.texture;
    this.ssrMaterial.uniforms.tNormal.value = this.normalRenderTarget.texture;
    this.ssrMaterial.uniforms.tMetalness.value = this.metalnessRenderTarget.texture;
    this.ssrMaterial.uniforms.tDepth.value = this.beautyRenderTarget.depthTexture;
    this.ssrMaterial.uniforms.thickness.value = this.thickness;
    this.ssrMaterial.uniforms.resolution.value.set(this.width, this.height);
    if (this.camera) this._syncCameraUniforms(this.camera);

    this.normalMaterial = new MeshNormalMaterial();
    this.normalMaterial.blending = NoBlending;

    this.metalnessOnMaterial = new MeshBasicMaterial({ color: 'white' });
    this.metalnessOffMaterial = new MeshBasicMaterial({ color: 'black' });
    this.metalnessOffMaterial.userData.ssrMaskLevel = 0;
    this.metalnessOnMaterial.userData.ssrMaskLevel = MASK_LEVELS;

    this.blurMaterial = new ShaderMaterial({
      defines: Object.assign({}, SSRBlurShader.defines),
      uniforms: UniformsUtils.clone(SSRBlurShader.uniforms),
      vertexShader: SSRBlurShader.vertexShader,
      fragmentShader: SSRBlurShader.fragmentShader,
    });
    this.blurMaterial.uniforms.tDiffuse.value = this.ssrRenderTarget.texture;
    this.blurMaterial.uniforms.resolution.value.set(this.width, this.height);

    this.blurMaterial2 = new ShaderMaterial({
      defines: Object.assign({}, SSRBlurShader.defines),
      uniforms: UniformsUtils.clone(SSRBlurShader.uniforms),
      vertexShader: SSRBlurShader.vertexShader,
      fragmentShader: SSRBlurShader.fragmentShader,
    });
    this.blurMaterial2.uniforms.tDiffuse.value = this.blurRenderTarget.texture;
    this.blurMaterial2.uniforms.resolution.value.set(this.width, this.height);

    this.depthRenderMaterial = new ShaderMaterial({
      defines: Object.assign({}, SSRDepthShader.defines),
      uniforms: UniformsUtils.clone(SSRDepthShader.uniforms),
      vertexShader: SSRDepthShader.vertexShader,
      fragmentShader: SSRDepthShader.fragmentShader,
      blending: NoBlending,
    });
    this.depthRenderMaterial.uniforms.tDepth.value = this.beautyRenderTarget.depthTexture;

    this.copyMaterial = new ShaderMaterial({
      uniforms: UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendEquation: AddEquation,
      blendSrcAlpha: SrcAlphaFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
      blendEquationAlpha: AddEquation,
    });

    this.fsQuad = new FullScreenQuad(null);
  }

  /** pmndrs EffectComposer assigns this each frame; base Pass setter is a no-op. */
  set mainCamera(value) {
    this.camera = value;
  }

  get mainCamera() {
    return this.camera;
  }

  get resolutionScale() {
    return this._resolutionScale;
  }

  set resolutionScale(value) {
    this._resolutionScale = value;
    this.setSize(this.width, this.height);
  }

  dispose() {
    this.beautyRenderTarget.dispose();
    this.prevRenderTarget.dispose();
    this.normalRenderTarget.dispose();
    this.metalnessRenderTarget.dispose();
    this.ssrRenderTarget.dispose();
    this.blurRenderTarget.dispose();
    this.blurRenderTarget2.dispose();

    this.ssrMaterial.dispose();
    this.normalMaterial.dispose();
    this.metalnessOnMaterial.dispose();
    this.metalnessOffMaterial.dispose();
    for (const m of this._maskMaterials.values()) m.dispose();
    this._maskMaterials.clear();
    this.blurMaterial.dispose();
    this.blurMaterial2.dispose();
    this.copyMaterial.dispose();
    this.depthRenderMaterial.dispose();
    this.fsQuad.dispose();
  }

  /**
   * @param {import('three').WebGLRenderer} renderer
   * @param {import('three').WebGLRenderTarget|null} inputBuffer
   * @param {import('three').WebGLRenderTarget|null} outputBuffer
   */
  render(renderer, inputBuffer, outputBuffer) {
    const camera = this.camera;
    if (!camera || !this.scene) return;

    this._syncCameraUniforms(camera);
    const writeBuffer = this.renderToScreen ? null : outputBuffer;

    renderer.setRenderTarget(this.beautyRenderTarget);
    renderer.clear();
    renderer.render(this.scene, camera);

    this._renderOverride(renderer, this.normalMaterial, this.normalRenderTarget, 0, 0);

    if (this.selective) {
      this._renderMetalness(renderer, this.metalnessOnMaterial, this.metalnessRenderTarget, 0, 0);
    }

    this.ssrMaterial.uniforms.opacity.value = this.opacity;
    this.ssrMaterial.uniforms.maxDistance.value = this.maxDistance;
    this.ssrMaterial.uniforms.thickness.value = this.thickness;
    this._renderPass(renderer, this.ssrMaterial, this.ssrRenderTarget);

    if (this.blur) {
      this._renderPass(renderer, this.blurMaterial, this.blurRenderTarget);
      this._renderPass(renderer, this.blurMaterial2, this.blurRenderTarget2);
    }

    const ssrTex = this.blur ? this.blurRenderTarget2.texture : this.ssrRenderTarget.texture;
    // Prefer the composer frame (includes sky backdrop) as the beauty base.
    const baseTex = inputBuffer?.texture || this.beautyRenderTarget.texture;

    switch (this.output) {
      case SSRPass.OUTPUT.Default: {
        if (this.bouncing) {
          this.copyMaterial.uniforms.tDiffuse.value = this.beautyRenderTarget.texture;
          this.copyMaterial.blending = NoBlending;
          this._renderPass(renderer, this.copyMaterial, this.prevRenderTarget);

          this.copyMaterial.uniforms.tDiffuse.value = ssrTex;
          this.copyMaterial.blending = NormalBlending;
          this._renderPass(renderer, this.copyMaterial, this.prevRenderTarget);

          this.copyMaterial.uniforms.tDiffuse.value = this.prevRenderTarget.texture;
          this.copyMaterial.blending = NoBlending;
          this._renderPass(renderer, this.copyMaterial, writeBuffer);
        } else {
          this.copyMaterial.uniforms.tDiffuse.value = baseTex;
          this.copyMaterial.blending = NoBlending;
          this._renderPass(renderer, this.copyMaterial, writeBuffer);

          this.copyMaterial.uniforms.tDiffuse.value = ssrTex;
          this.copyMaterial.blending = NormalBlending;
          this._renderPass(renderer, this.copyMaterial, writeBuffer);
        }
        break;
      }
      case SSRPass.OUTPUT.SSR: {
        this.copyMaterial.uniforms.tDiffuse.value = ssrTex;
        this.copyMaterial.blending = NoBlending;
        this._renderPass(renderer, this.copyMaterial, writeBuffer);
        break;
      }
      case SSRPass.OUTPUT.Beauty: {
        this.copyMaterial.uniforms.tDiffuse.value = this.beautyRenderTarget.texture;
        this.copyMaterial.blending = NoBlending;
        this._renderPass(renderer, this.copyMaterial, writeBuffer);
        break;
      }
      case SSRPass.OUTPUT.Depth: {
        this._renderPass(renderer, this.depthRenderMaterial, writeBuffer);
        break;
      }
      case SSRPass.OUTPUT.Normal: {
        this.copyMaterial.uniforms.tDiffuse.value = this.normalRenderTarget.texture;
        this.copyMaterial.blending = NoBlending;
        this._renderPass(renderer, this.copyMaterial, writeBuffer);
        break;
      }
      case SSRPass.OUTPUT.Metalness: {
        this.copyMaterial.uniforms.tDiffuse.value = this.metalnessRenderTarget.texture;
        this.copyMaterial.blending = NoBlending;
        this._renderPass(renderer, this.copyMaterial, writeBuffer);
        break;
      }
      default:
        break;
    }
  }

  setSize(width, height) {
    this.width = width;
    this.height = height;

    const effectiveWidth = Math.max(1, Math.round(this.resolutionScale * width));
    const effectiveHeight = Math.max(1, Math.round(this.resolutionScale * height));

    this.ssrMaterial.defines.MAX_STEP = Math.sqrt(
      effectiveWidth * effectiveWidth + effectiveHeight * effectiveHeight,
    );
    this.ssrMaterial.needsUpdate = true;

    this.beautyRenderTarget.setSize(width, height);
    this.normalRenderTarget.setSize(width, height);
    this.metalnessRenderTarget.setSize(width, height);
    this.ssrRenderTarget.setSize(effectiveWidth, effectiveHeight);
    this.prevRenderTarget.setSize(effectiveWidth, effectiveHeight);
    this.blurRenderTarget.setSize(effectiveWidth, effectiveHeight);
    this.blurRenderTarget2.setSize(effectiveWidth, effectiveHeight);

    this.ssrMaterial.uniforms.resolution.value.set(effectiveWidth, effectiveHeight);
    if (this.camera) this._syncCameraUniforms(this.camera);

    this.blurMaterial.uniforms.resolution.value.set(effectiveWidth, effectiveHeight);
    this.blurMaterial2.uniforms.resolution.value.set(effectiveWidth, effectiveHeight);
  }

  _syncCameraUniforms(camera) {
    const perspective = camera.isPerspectiveCamera || camera instanceof PerspectiveCamera;
    if (this.ssrMaterial.defines.PERSPECTIVE_CAMERA !== perspective) {
      this.ssrMaterial.defines.PERSPECTIVE_CAMERA = perspective;
      this.ssrMaterial.needsUpdate = true;
    }
    this.ssrMaterial.uniforms.cameraNear.value = camera.near;
    this.ssrMaterial.uniforms.cameraFar.value = camera.far;
    this.ssrMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    this.ssrMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
    this.depthRenderMaterial.uniforms.cameraNear.value = camera.near;
    this.depthRenderMaterial.uniforms.cameraFar.value = camera.far;
  }

  _renderPass(renderer, passMaterial, renderTarget, clearColor, clearAlpha) {
    this.originalClearColor.copy(renderer.getClearColor(this.tempColor));
    const originalClearAlpha = renderer.getClearAlpha();
    const originalAutoClear = renderer.autoClear;

    renderer.setRenderTarget(renderTarget);
    renderer.autoClear = false;
    if (clearColor !== undefined && clearColor !== null) {
      renderer.setClearColor(clearColor);
      renderer.setClearAlpha(clearAlpha || 0.0);
      renderer.clear();
    }

    this.fsQuad.material = passMaterial;
    this.fsQuad.render(renderer);

    renderer.autoClear = originalAutoClear;
    renderer.setClearColor(this.originalClearColor);
    renderer.setClearAlpha(originalClearAlpha);
  }

  _renderOverride(renderer, overrideMaterial, renderTarget, clearColor, clearAlpha) {
    this.originalClearColor.copy(renderer.getClearColor(this.tempColor));
    const originalClearAlpha = renderer.getClearAlpha();
    const originalAutoClear = renderer.autoClear;

    renderer.setRenderTarget(renderTarget);
    renderer.autoClear = false;

    const clearCol = overrideMaterial.clearColor ?? clearColor;
    const clearA = overrideMaterial.clearAlpha ?? clearAlpha;
    if (clearCol !== undefined && clearCol !== null) {
      renderer.setClearColor(clearCol);
      renderer.setClearAlpha(clearA || 0.0);
      renderer.clear();
    }

    this.scene.overrideMaterial = overrideMaterial;
    renderer.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;

    renderer.autoClear = originalAutoClear;
    renderer.setClearColor(this.originalClearColor);
    renderer.setClearAlpha(originalClearAlpha);
  }

  /** Shared grey material for one reflectivity level (0..MASK_LEVELS). */
  _maskLevelMaterial(level) {
    if (level <= 0) return this.metalnessOffMaterial;
    if (level >= MASK_LEVELS) return this.metalnessOnMaterial;
    let mat = this._maskMaterials.get(level);
    if (!mat) {
      const v = level / MASK_LEVELS;
      mat = new MeshBasicMaterial({ color: new Color(v, v, v) });
      this._maskMaterials.set(level, mat);
    }
    return mat;
  }

  /**
   * Mask material(s) for a selected mesh: its roughness decides how strong the reflection is,
   * per material slot, so a glossy face next to a rough one is not treated alike.
   * @param {import('three').Material|import('three').Material[]} material
   */
  _maskMaterialFor(material) {
    const level = (m) => Math.round(
      ssrReflectivity(m?.roughness, this.roughnessGate) * MASK_LEVELS,
    );
    if (Array.isArray(material)) return material.map((m) => this._maskLevelMaterial(level(m)));
    return this._maskLevelMaterial(level(material));
  }

  _renderMetalness(renderer, overrideMaterial, renderTarget, clearColor, clearAlpha) {
    this.originalClearColor.copy(renderer.getClearColor(this.tempColor));
    const originalClearAlpha = renderer.getClearAlpha();
    const originalAutoClear = renderer.autoClear;
    const originalBackground = this.scene.background;
    const originalFog = this.scene.fog;
    const selects = Array.isArray(this._selects) ? this._selects : [];

    renderer.setRenderTarget(renderTarget);
    renderer.autoClear = false;
    this.scene.background = null;
    this.scene.fog = null;

    const clearCol = overrideMaterial.clearColor ?? clearColor;
    const clearA = overrideMaterial.clearAlpha ?? clearAlpha;
    if (clearCol !== undefined && clearCol !== null) {
      renderer.setClearColor(clearCol);
      renderer.setClearAlpha(clearA || 0.0);
      renderer.clear();
    }

    const selectSet = new Set(selects);
    this.scene.traverseVisible((child) => {
      if (!child.isMesh) return;
      child._SSRPassBackupMaterial = child.material;
      child.material = selectSet.has(child)
        ? this._maskMaterialFor(child.material)
        : this.metalnessOffMaterial;
    });
    renderer.render(this.scene, this.camera);
    this.scene.traverseVisible((child) => {
      if (child._SSRPassBackupMaterial !== undefined) {
        child.material = child._SSRPassBackupMaterial;
        delete child._SSRPassBackupMaterial;
      }
    });

    renderer.autoClear = originalAutoClear;
    renderer.setClearColor(this.originalClearColor);
    renderer.setClearAlpha(originalClearAlpha);
    this.scene.background = originalBackground;
    this.scene.fog = originalFog;
  }
}

SSRPass.OUTPUT = {
  Default: 0,
  SSR: 1,
  Beauty: 3,
  Depth: 4,
  Normal: 5,
  Metalness: 7,
};
