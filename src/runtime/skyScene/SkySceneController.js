/**
 * Loads the sky scene level for the current Skybox and hands it to the backdrop (Part D render).
 *
 * The sky scene is a second SceneView that shares the main renderer. Its objects are built
 * from `public/assets/skyboxes/<skySceneLevel>.json` and drawn behind the level. Only one
 * sky scene is kept per view: changing the level disposes the old one, and a load that
 * finishes after a newer request is thrown away.
 *
 * Runtime adapter only: no React, no editor imports. The caller passes `createView`, so this
 * module does not import SceneView (SceneView imports this module).
 */

import { deserializeLevel } from '../../serialization/LevelDeserializer.js';
import { findSkyboxActor } from '../../rules/skyboxActorRule.js';
import { skySceneLevelUrl } from '../../rules/skySceneRule.js';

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
  }

  /** Asset resolver for the sky view's textures and models. Set from the main view. */
  setAssetResolver(resolver) {
    this._assetResolver = resolver || null;
  }

  /**
   * Apply `{ levelName, parallaxScale }` or null (no sky scene). Reloads only when the level
   * name changes; the parallax scale is always updated.
   */
  setTarget(target) {
    const levelName = target?.levelName || null;
    this.backdrop.setParallaxScale(target?.parallaxScale || 0);
    if (levelName === this._levelName) return;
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
    this.backdrop.setSkyScene(null);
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
    this.backdrop.setSkyScene(view.scene, () => view.dispose());
  }
}

async function defaultFetchLevelData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}
