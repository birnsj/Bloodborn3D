/**
 * Loads the sky scene level for the current Skybox and hands it to the backdrop (Part D render).
 *
 * The sky scene is a second SceneView that shares the main renderer. Its objects are built
 * from `public/assets/Engine Content/Skyboxes/<skySceneLevel>.json` and drawn behind the level. Only one
 * sky scene is kept per view: changing the level disposes the old one, and a load that
 * finishes after a newer request is thrown away.
 *
 * Runtime adapter only: no React, no editor imports. The caller passes `createView`, so this
 * module does not import SceneView (SceneView imports this module).
 */

import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { findSkyboxActor } from '../../rules/skyboxActorRule.js';
import { skySceneLevelUrl } from '../../rules/skySceneRule.js';
import { applySkySceneLighting, createSkySceneLights } from './skySceneLights.js';

export class SkySceneController {
  /**
   * @param {{
   *   backdrop: import('./SkySceneBackdrop.js').SkySceneBackdrop,
   *   createView: () => { scene: any, setAssetResolver(r: any): void, syncFromWorld(w: any): void, dispose(): void },
   *   fetchLevelData?: (url: string) => Promise<any>,
   *   warn?: (...args: any[]) => void,
   * }} options
   */
  constructor({ backdrop, createView, fetchLevelData = defaultFetchLevelData, warn = console.warn }) {
    this.backdrop = backdrop;
    this._createView = createView;
    this._fetchLevelData = fetchLevelData;
    this._warn = warn;
    this._assetResolver = null;
    /** Sky level currently applied (or loading), by name. */
    this._levelName = null;
    /** Increases on every request, so a late load can tell it has been superseded. */
    this._token = 0;
    /** The attached sky view, while one is shown. */
    this._view = null;
    /** Skybox lighting for the sky scene, or null to keep the sky level's own lights. */
    this._lighting = null;
    /** Lights added to the attached sky view, while the Skybox lighting is on. */
    this._skyLights = null;
  }

  /** Asset resolver for the sky view's textures and models. Set from the main view. */
  setAssetResolver(resolver) {
    this._assetResolver = resolver || null;
  }

  /**
   * Apply `{ levelName, parallaxScale, lighting, rotation, levelRotation, offset }` or null
   * (no sky scene). Reloads only when the level name changes; parallax, the Skybox lighting,
   * and the level yaw / offset are always updated.
   */
  setTarget(target) {
    const levelName = target?.levelName || null;
    this.backdrop.setParallaxScale(target?.parallaxScale || 0);
    this.backdrop.setSkyTurn(target?.levelRotation || 0, target?.offset || 0);
    const assetRotation = Number(target?.rotation) || 0;
    const levelRotation = Number(target?.levelRotation) || 0;
    this._lighting = target?.lighting
      ? { lighting: target.lighting, rotation: assetRotation + levelRotation }
      : null;
    if (levelName === this._levelName) {
      this._syncSkyLights();
      return;
    }
    this._levelName = levelName;
    const token = ++this._token;
    this.backdrop.setSkyScene(null);
    if (!levelName) return;
    this._load(levelName, token);
  }

  /** Drops the sky scene and ignores any load still in flight. */
  dispose() {
    this._token++;
    this._levelName = null;
    this._lighting = null;
    this.backdrop.setSkyScene(null);
  }

  /** Adds, updates or removes the Skybox lights on the attached sky view. */
  _syncSkyLights() {
    const view = this._view;
    if (!view) return;
    if (!this._lighting) {
      this._skyLights?.group.parent?.remove(this._skyLights.group);
      this._skyLights = null;
      return;
    }
    if (!this._skyLights) {
      this._skyLights = createSkySceneLights();
      view.scene.add(this._skyLights.group);
    }
    applySkySceneLighting(this._skyLights, this._lighting.lighting, this._lighting.rotation);
  }

  async _load(levelName, token) {
    let world;
    try {
      const data = await this._fetchLevelData(skySceneLevelUrl(levelName));
      if (token !== this._token) return;
      world = deserializeLevel(data);
    } catch (err) {
      if (token === this._token) {
        this._warn(`[BloodBound] Sky scene "${levelName}" could not be loaded.`, err);
      }
      return;
    }
    // A sky level sets the sky. A Skybox actor inside it would recurse, so it is refused.
    if (findSkyboxActor(world)) {
      this._warn(`[BloodBound] Sky scene "${levelName}" holds a Skybox actor; it is not drawn.`);
      return;
    }
    const view = this._createView();
    view.setAssetResolver(this._assetResolver);
    view.syncFromWorld(world);
    if (token !== this._token) {
      view.dispose();
      return;
    }
    this._view = view;
    this.backdrop.setSkyScene(view.scene, () => {
      if (this._view === view) {
        this._view = null;
        this._skyLights = null;
      }
      view.dispose();
    });
    this._syncSkyLights();
  }
}

async function defaultFetchLevelData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}
