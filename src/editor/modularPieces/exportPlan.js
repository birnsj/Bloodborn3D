/**
 * What an export would do, computed before anything is written.
 */

import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  CONTENT_SCOPE_ENGINE,
  CONTENT_SCOPE_PROJECT,
} from '../../assets/projectEngineContent.js';
import { isValidFolderName, normalizeFolderPath } from '../../assets/contentFolders.js';
import { gridSignature } from '../../materials/modularGridSpec.js';
import { rowErrors, rowName } from './draftStore.js';
import { planGridAssets } from './gridAssets.js';

export const CONFLICT_ACTIONS = Object.freeze(['skip', 'keep', 'overwrite']);

const SCOPE_ROOTS = {
  [CONTENT_SCOPE_ENGINE]: ENGINE_CONTENT_ROOT,
  [CONTENT_SCOPE_PROJECT]: PROJECT_CONTENT_ROOT,
};

export function defaultDestinations(scope = CONTENT_SCOPE_ENGINE) {
  const pieces = `${SCOPE_ROOTS[scope]}/Modular Pieces`;
  return { pieces, textures: `${pieces}/Textures` };
}

export const materialsFolderFor = (destinations) => `${destinations.pieces}/Materials`;

export function destinationScope(folder) {
  const path = normalizeFolderPath(folder);
  for (const [scope, root] of Object.entries(SCOPE_ROOTS)) {
    if (path === root || path.startsWith(`${root}/`)) return scope;
  }
  return null;
}

/** @returns {string[]} problems; empty when both folders can be written. */
export function validateDestinations(destinations) {
  const problems = [];
  for (const [label, folder] of [['Pieces', destinations.pieces], ['Textures', destinations.textures]]) {
    const path = normalizeFolderPath(folder);
    if (!destinationScope(path)) {
      problems.push(`${label} folder must be inside ${ENGINE_CONTENT_ROOT} or ${PROJECT_CONTENT_ROOT}.`);
    } else if (!path.split('/').slice(1).every(isValidFolderName)) {
      problems.push(`${label} folder names can use letters, numbers, spaces, . + - _.`);
    }
  }
  if (!problems.length && destinationScope(destinations.pieces) !== destinationScope(destinations.textures)) {
    problems.push('Pieces and textures must be in the same content root, so Engine Content never depends on a project.');
  }
  return problems;
}

function uniqueName(name, used) {
  let candidate = name;
  for (let n = 2; used.has(candidate.toLowerCase()); n += 1) candidate = `${name} (${n})`;
  return candidate;
}

export function buildExportPlan({ rows, registry, destinations }) {
  const folder = normalizeFolderPath(destinations.pieces);
  const existing = (registry?.assets || []).filter((a) => a.kind === 'prefab' && a.folder === folder);
  const used = new Set(existing.map((a) => String(a.name).toLowerCase()));
  const claimed = new Set();
  const items = [];
  const invalid = [];

  for (const row of rows) {
    const name = rowName(row);
    const errors = rowErrors(row);
    if (errors.length) {
      invalid.push({ rowId: row.id, name, message: errors[0] });
      continue;
    }
    const free = existing.filter((a) => !claimed.has(a.id));
    const previous = free.find((a) => row.exports.some((e) => e.prefabId === a.id));
    const match = previous || free.find((a) => String(a.name).toLowerCase() === name.toLowerCase());
    if (match) claimed.add(match.id);

    const createName = uniqueName(name, used);
    used.add(createName.toLowerCase());
    items.push({
      row,
      name,
      createName,
      conflict: match
        ? { prefabId: match.id, existingName: match.name, reason: previous ? 'previous' : 'name' }
        : null,
    });
  }

  return { scope: destinationScope(folder), items, invalid };
}

/** Conflicts are skipped unless the designer picks otherwise. */
export function actionFor(item, actions = {}) {
  if (!item.conflict) return 'create';
  const chosen = actions[item.row.id];
  return CONFLICT_ACTIONS.includes(chosen) ? chosen : 'skip';
}

export function summarizeExport({ plan, actions, registry }) {
  const summary = { create: 0, overwrite: 0, skip: 0, newTextures: 0, newMaterials: 0 };
  const signatures = new Set();
  for (const item of plan.items) {
    const action = actionFor(item, actions);
    if (action === 'skip') {
      summary.skip += 1;
      continue;
    }
    summary[action === 'overwrite' ? 'overwrite' : 'create'] += 1;
    const signature = gridSignature(item.row.grid);
    if (signatures.has(signature)) continue;
    signatures.add(signature);
    const grid = planGridAssets({ settings: item.row.grid, registry, scope: plan.scope });
    if (grid.needsTexture && !grid.texture) summary.newTextures += 1;
    if (!grid.material) summary.newMaterials += 1;
  }
  return summary;
}
