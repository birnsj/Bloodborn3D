/**
 * Compact BloodBound editor snapshot for Ask (not full level JSON).
 * Kept short to control tokens; refreshed on every Ask.
 */

const MAX_SELECTED = 12;
const MAX_SCENE_TYPES = 24;

function round3(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 1000) / 1000;
}

function summarizeActor(actor) {
  if (!actor) return null;
  const t = actor.transform;
  const pos = t?.position || t?.pos || [0, 0, 0];
  const comps = (actor.components || [])
    .map((c) => c?.type)
    .filter(Boolean);
  const line = {
    id: actor.id,
    name: actor.name || 'Actor',
    components: comps,
    position: [round3(pos[0]), round3(pos[1]), round3(pos[2])],
    visible: actor.visible !== false,
    locked: Boolean(actor.locked),
  };
  if (actor.parentId) line.parentId = actor.parentId;
  if (actor.tags?.length) line.tags = actor.tags.slice(0, 8);
  if (actor.prefab?.prefabId) line.prefabId = actor.prefab.prefabId;
  if (actor.authoringLayerId) line.authoringLayerId = actor.authoringLayerId;
  // Brush / mesh hints when present
  const brush = actor.components?.find((c) => /brush/i.test(String(c.type || '')));
  if (brush) {
    line.brush = {
      type: brush.type,
      solidType: brush.solidType || brush.mode || undefined,
      operation: brush.operation || undefined,
    };
  }
  return line;
}

function countComponentTypes(world) {
  const counts = Object.create(null);
  for (const actor of world?.actors || []) {
    for (const c of actor.components || []) {
      const type = c?.type;
      if (!type) continue;
      counts[type] = (counts[type] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SCENE_TYPES)
    .map(([type, count]) => `${type}:${count}`);
}

/**
 * @param {{
 *   world?: object | null,
 *   selectedActorIds?: string[],
 *   levelName?: string,
 *   mode?: string,
 *   workspace?: string,
 * }} opts
 * @returns {string}
 */
export function buildAskProjectContext({
  world = null,
  selectedActorIds = [],
  levelName = '',
  mode = 'edit',
  workspace = 'level',
} = {}) {
  const actors = world?.actors || [];
  const selected = [];
  for (const id of selectedActorIds.slice(0, MAX_SELECTED)) {
    const actor = world?.getActor?.(id) || actors.find((a) => a.id === id);
    const summary = summarizeActor(actor);
    if (summary) selected.push(summary);
  }

  const payload = {
    units: '100 editor units = 1 meter',
    workspace: workspace || 'level',
    editorMode: mode || 'edit',
    levelFile: levelName || 'untitled',
    mapMode: world?.mapMode || 'additive',
    actorCount: actors.length,
    componentTallies: countComponentTypes(world),
    selectionCount: selectedActorIds.length,
    selection: selected,
    notes: [
      'Answer using this snapshot. If something is missing, say what you need.',
      'Do not invent actors, components, or BloodBound features not listed here.',
    ],
  };

  return JSON.stringify(payload, null, 0);
}
