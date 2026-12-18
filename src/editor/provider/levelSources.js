// Where an EditorProvider loads and saves its level from. The shell uses the Levels folder;
// a sky-scene session (Part E) temporarily swaps to the skyboxes folder via beginSkySceneSession.
import { listLevels, loadLevelFile, saveLevelFile } from '../../io/levelFileApi.js';
import { loadSkySceneFile, saveSkySceneFile } from '../../io/skySceneFileApi.js';

export const LEVELS_FOLDER_SOURCE = Object.freeze({
  list: listLevels,
  load: loadLevelFile,
  save: saveLevelFile,
});

/**
 * The editor names files with `.json` (save writes `name.json`), but the sky scene API takes the
 * bare name the Skybox refers to (`skySceneLevel`) and refuses anything else.
 */
export function bareSkySceneName(name) {
  return String(name ?? '').replace(/\.json$/i, '');
}

export const SKY_SCENE_SOURCE = Object.freeze({
  list: async () => [],
  load: (name) => loadSkySceneFile(bareSkySceneName(name)),
  save: (name, levelData) => saveSkySceneFile(bareSkySceneName(name), levelData),
});

/**
 * Sky scene source that runs `onAfterSave(bareName)` after a successful write (awaited so a
 * Skybox link can land before the registry refresh that follows save).
 */
export function createSkySceneSource({ onAfterSave } = {}) {
  return {
    list: async () => [],
    load: (name) => loadSkySceneFile(bareSkySceneName(name)),
    save: async (name, levelData) => {
      await saveSkySceneFile(bareSkySceneName(name), levelData);
      await onAfterSave?.(bareSkySceneName(name));
    },
  };
}
