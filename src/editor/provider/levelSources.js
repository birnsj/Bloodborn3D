// Where an EditorProvider loads and saves its level from. The outer editor uses the Levels
// folder; a nested sky-scene editor (Part E) uses the skyboxes folder and starts with no
// level list of its own.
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
