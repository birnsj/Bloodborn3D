/**
 * SceneView mixin: render quality presets (see core/renderQuality.js).
 *
 * The preset is a cap on runtime cost. It never edits authored data: shadow map sizes, SSR and
 * multisampling in the level stay as saved, and the live values are the lower of authored and cap.
 */
import { applyShadowMapCap } from '../createThreeLight.js';
import {
  normalizeRenderQualityId,
  resolveRenderQuality,
} from '../../core/renderQuality.js';

export class RenderQualityMethods {
  /**
   * Choose the quality preset. Null or an unknown id means the default for the mode
   * (Ultra while editing, High while playing).
   * @param {string|null} id
   */
  setRenderQuality(id) {
    this._renderQualityId = normalizeRenderQualityId(id);
    this._syncRenderQuality();
  }

  /** The preset id set by `setRenderQuality`, or null for the mode default. */
  getRenderQualityId() {
    return this._renderQualityId ?? null;
  }

  /** The budget currently in force (resolved for the edit or play mode). */
  getRenderQualityBudget() {
    return resolveRenderQuality(this._renderQualityId, { editMode: Boolean(this.editMode) });
  }

  /**
   * Re-apply the budget when it changed, including when Play flips the mode default.
   * Cheap when nothing changed: one object compare.
   */
  _syncRenderQuality() {
    const budget = this.getRenderQualityBudget();
    if (budget === this._appliedRenderQuality) return budget;
    this._appliedRenderQuality = budget;

    if (this.ownsRenderer && this.renderer?.setPixelRatio) {
      this._applyOutputPixelRatio();
      // The composer's buffers follow the drawing buffer.
      const size = this._size;
      if (size?.width > 0) this.postProcessingController?.setSize?.(size.width, size.height);
    }
    this._applyShadowMapQuality(budget);
    this.atmosphere?.setVolumetricStepsCap?.(budget.volumetricStepsMax);
    this.postProcessingController?.setQualityBudget?.({
      ssrScale: budget.ssrScale,
      multisamplingMax: budget.multisamplingMax,
    });
    return budget;
  }

  /** Clamp every existing shadow-casting light to the preset (new lights are clamped when built). */
  _applyShadowMapQuality(budget = this.getRenderQualityBudget()) {
    let changed = false;
    this.scene?.traverse?.((obj) => {
      if (obj.isLight && applyShadowMapCap(obj, budget.shadowMapMax)) changed = true;
    });
    if (changed && this.renderer?.shadowMap) this.renderer.shadowMap.needsUpdate = true;
  }

  /** Planar reflector sync options for a budget. */
  _planarQualityOptions(budget = this.getRenderQualityBudget()) {
    return {
      maxCount: budget.planarMax,
      maxRtSize: budget.planarRtMax,
      qualityScale: budget.planarScale,
      minUpdateInterval: budget.planarMinInterval,
    };
  }
}
