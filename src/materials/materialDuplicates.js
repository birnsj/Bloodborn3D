/**
 * Read-only analysis of material duplicates: standalone materials that use the same textures and
 * differ only in a few fields. It never changes anything; the guided "Convert to instance of..."
 * (and a human) decide what to do with the report.
 *
 * Pure and engine-neutral.
 */
import { normalizeMaterialDefinition } from './MaterialDefinition.js';
import { diffMaterialFields, isMaterialInstance } from './materialInstance.js';

function textureKey(def) {
  const maps = Object.entries(def)
    .filter(([key, value]) => key.endsWith('MapId') && typeof value === 'string' && value)
    .map(([key, value]) => `${key}=${value}`)
    .sort();
  return maps.length ? `${def.shadingModel}|${maps.join(',')}` : null;
}

/**
 * Group standalone materials that share the same texture set and shading model.
 * Materials with no textures are skipped (nothing to share). Instances are skipped (already linked).
 *
 * @param {object[]} definitions raw material definitions
 * @returns {{ key: string, parentId: string, members: { id: string, name: string, differences: { key: string, from: any, to: any }[] }[] }[]}
 *   `parentId` is the member closest to all others (fewest total differing fields); each member lists
 *   the fields that differ from it.
 */
export function analyzeMaterialDuplicates(definitions) {
  const groups = new Map();
  for (const raw of definitions || []) {
    const def = normalizeMaterialDefinition(raw);
    if (!def || isMaterialInstance(def)) continue;
    const key = textureKey(def);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(def);
  }

  const report = [];
  for (const [key, members] of groups) {
    if (members.length < 2) continue;
    let best = null;
    for (const candidate of members) {
      const total = members.reduce((n, m) => n + (m === candidate ? 0 : diffMaterialFields(m, candidate).length), 0);
      if (!best || total < best.total) best = { candidate, total };
    }
    const parent = best.candidate;
    report.push({
      key,
      parentId: parent.id,
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        differences: m === parent ? [] : diffMaterialFields(m, parent),
      })),
    });
  }
  return report.sort((a, b) => b.members.length - a.members.length || a.key.localeCompare(b.key));
}
