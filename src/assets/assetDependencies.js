/**
 * Asset dependency graph (engine-neutral, pure data in / pure data out).
 *
 * One system answers "what does this asset use?", "what uses this asset?", "what is missing?",
 * "what happens if I delete it?" and "what must ship with this level?" for every asset type:
 * textures, meshes, materials (incl. instances), prefabs, particles, lensflares, skyboxes (and their
 * sky scenes), controllers, audio / video, timelines, levels, characters (and their Prefabs), animations and the project
 * Game Settings (Starting Map).
 *
 * The graph is DERIVED from the documents on disk every time it is asked for. Nothing is stored, so
 * there is no index to go stale after a save, rename, duplicate, move or project switch. Editing the
 * open level without saving is handled by `withDocumentOverride`, which swaps one owner's outgoing
 * edges for the live document.
 *
 * Reference keys below were taken from every shipped document (see `assetDependencies.test.js`,
 * which re-checks them against the real files so a new key cannot silently go untracked).
 *
 * No Three.js, React, Rapier or Node imports: the dev server, the editor, the player tooling and the
 * tests all share this file.
 */

import { classifyContentScope } from './projectEngineContent.js';
import { normalizeStartingMapRef } from '../core/gameSettings.js';

export const NODE_KIND = Object.freeze({
  character: 'character',
  animation: 'animation',
  settings: 'settings',
});

/** The project's Game Settings behave like a document that points at the Starting Map level. */
export const GAME_SETTINGS_NODE_ID = 'game-settings';

/** Exact keys whose string value is an asset id (hard: the asset cannot work without it). */
const HARD_KEYS = new Set([
  'materialId', 'assetId', 'textureAssetId', 'meshAssetId', 'imageAssetId',
  'cloudTextureAssetId',
  'environmentAssetId', 'skyboxAssetId', 'lensflareAssetId', 'particleAssetId',
  'prefabId', 'nestedPrefabIds', 'playerPrefabId', 'controllerAssetId', 'characterId', 'startingWeaponPrefabId', 'defaultClip',
  'animationId', 'mapId', 'spotMapId',
  'footstepSoundId', 'bodyHitSoundId', 'objectHitSoundId', 'wallSoundId',
  'hitDecalMaterialId',
  'hitDecalWeaponId',
  'hitParticleAssetId',
  'muzzleFlashParticleAssetId',
  'fireSoundId',
  'reloadSoundId',
  'emptySoundId',
  'songAssetId',
]);

/** Every material map slot (`baseColorMapId`, `clearcoatNormalMapId`, …) and water `normalMap0Id`. */
const MAP_SLOT_KEY = /(?:MapId|Map\d+Id)$/;

/** Character locomotion slots (`idleAnimationId`, `runAnimationId`, ...): each holds an animation document id. */
const ANIMATION_SLOT_KEY = /[a-z]AnimationId$/;

/**
 * Provenance only: where something was made from. Shown in Find References, but it does not make an
 * asset "used", is not part of a packaging closure and does not block deleting the source.
 */
const SOFT_KEYS = new Set([
  'sourceTextureId', 'pbrSourceTextureId', 'generatedNormalMapId', 'generatedRoughnessMapId',
  'derivedFrom', 'sourceMeshId', 'previewTextureAssetId',
]);

/** Objects whose property VALUES are material ids and whose property names are slots / faces. */
const MATERIAL_MAP_CONTAINERS = new Set(['faceMaterials', 'materialOverrides']);

const REFERENCE_LABELS = {
  materialId: 'Material',
  assetId: 'Asset',
  textureAssetId: 'Texture',
  meshAssetId: 'Mesh',
  imageAssetId: 'Image',
  cloudTextureAssetId: 'Cloud texture',
  environmentAssetId: 'Environment map',
  skyboxAssetId: 'Skybox',
  lensflareAssetId: 'Lensflare',
  particleAssetId: 'Particle system',
  prefabId: 'Prefab',
  nestedPrefabIds: 'Nested prefab',
  playerPrefabId: 'Player prefab',
  controllerAssetId: 'Play controller',
  characterId: 'Character',
  startingWeaponPrefabId: 'Starting weapon',
  defaultClip: 'Default clip',
  animationId: 'Animation',
  mapId: 'Texture',
  spotMapId: 'Spot light texture',
  footstepSoundId: 'Footstep sound',
  bodyHitSoundId: 'Body hit sound',
  objectHitSoundId: 'Object hit sound',
  wallSoundId: 'Wall sound',
  hitDecalMaterialId: 'Hit decal',
  hitDecalWeaponId: 'Hit decal weapon',
  hitParticleAssetId: 'Hit particle',
  muzzleFlashParticleAssetId: 'Muzzle flash',
  fireSoundId: 'Fire sound',
  reloadSoundId: 'Reload sound',
  emptySoundId: 'Empty sound',
  songAssetId: 'Song',
  faceMaterials: 'Face material',
  materialOverrides: 'Material slot override',
  parentId: 'Parent asset',
  startingMap: 'Starting Map',
  skySceneLevel: 'Sky scene',
  sourceTextureId: 'Source texture',
  pbrSourceTextureId: 'Source texture',
  generatedNormalMapId: 'Generated normal map',
  generatedRoughnessMapId: 'Generated roughness map',
  derivedFrom: 'Derived from',
  sourceMeshId: 'Extracted from mesh',
  previewTextureAssetId: 'Preview texture',
};

/** Human label for a reference key (`normalMapId` → "Normal map"). */
export function referenceKeyLabel(key) {
  const k = String(key || '');
  if (REFERENCE_LABELS[k]) return REFERENCE_LABELS[k];
  const leaf = leafReferenceKey(k);
  if (leaf !== k && REFERENCE_LABELS[leaf]) return REFERENCE_LABELS[leaf];
  const m = k.match(/^(.*?)(?:MapId|Map\d+Id)$/);
  const anim = k.match(/^([a-z]+)AnimationId$/);
  if (anim) return `${anim[1].charAt(0).toUpperCase()}${anim[1].slice(1)} animation`;
  if (m) {
    const words = m[1].replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
    return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)} map` : 'Texture map';
  }
  return k;
}

function leafReferenceKey(key) {
  const k = String(key || '');
  const dot = k.lastIndexOf('.');
  return dot >= 0 ? k.slice(dot + 1) : k;
}

function referenceKind(key, parentKey) {
  if (SOFT_KEYS.has(key)) return 'soft';
  if (HARD_KEYS.has(key) || MAP_SLOT_KEY.test(key) || ANIMATION_SLOT_KEY.test(key)) return 'hard';
  // Prefab instance overrides use dotted keys such as `player.startingWeaponPrefabId`.
  if (parentKey === 'overrides') {
    const leaf = leafReferenceKey(key);
    if (SOFT_KEYS.has(leaf)) return 'soft';
    if (HARD_KEYS.has(leaf) || MAP_SLOT_KEY.test(leaf) || ANIMATION_SLOT_KEY.test(leaf)) return 'hard';
  }
  if (MATERIAL_MAP_CONTAINERS.has(parentKey)) return 'container';
  return null;
}

/**
 * Collect every asset reference in one document.
 *
 * @param {unknown} doc parsed JSON (level, material, prefab, character, registry `meta`, …)
 * @param {{ ownerId?: string, ownerKind?: string }} [options]
 *   `ownerKind: 'material'` or `'prefab'` also reads the root `parentId` (the instance's parent).
 *   `parentId` is never read elsewhere: in levels and pawns it names another actor / node, not an asset.
 * @returns {{ targetId: string, key: string, path: string, soft: boolean }[]}
 */
export function extractAssetReferences(doc, { ownerId = '', ownerKind = '' } = {}) {
  const out = [];
  const push = (targetId, key, trail, soft) => {
    if (typeof targetId !== 'string' || !targetId.trim()) return;
    const id = targetId.trim();
    if (id === ownerId) return;
    out.push({ targetId: id, key, path: trail.join('.'), soft });
  };

  if ((ownerKind === 'material' || ownerKind === 'prefab') && doc && typeof doc === 'object' && !Array.isArray(doc)) {
    push(doc.parentId, 'parentId', ['parentId'], false);
  }

  const walk = (node, key, parentKey, trail) => {
    if (typeof node === 'string') {
      // A Character's own Prefab lives beside the character files, not in the Prefabs registry.
      if (ownerKind === 'character' && key === 'prefabId' && trail.length === 1) return;
      // `none` turns the default bullet hole off. It is not a material id.
      if (key === 'hitDecalMaterialId' && node.trim() === 'none') return;
      // `none` turns the default hit particles off. It is not a particle id.
      if (key === 'hitParticleAssetId' && node.trim() === 'none') return;
      // Legacy materials stored `default` before weapon prefabs existed.
      if (key === 'hitDecalWeaponId' && (node.trim() === 'default' || node.trim() === '')) return;
      const kind = referenceKind(key, parentKey);
      if (kind === 'soft') push(node, key, trail, true);
      else if (kind === 'hard') push(node, key, trail, false);
      else if (kind === 'container') push(node, parentKey, trail, false);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, key, parentKey, [...trail, i]));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) walk(v, k, key, [...trail, k]);
    }
  };
  walk(doc, '', '', []);
  return out;
}

/** Merge raw references into per-target edges: `{ to, soft, keys[], count, via[] }`. */
function aggregateRefs(refs, via = '') {
  const byTarget = new Map();
  for (const ref of refs) {
    const k = `${ref.soft ? 's' : 'h'}|${ref.targetId}`;
    let edge = byTarget.get(k);
    if (!edge) {
      edge = { to: ref.targetId, soft: ref.soft, keys: [], count: 0, via: [] };
      byTarget.set(k, edge);
    }
    if (!edge.keys.includes(ref.key)) edge.keys.push(ref.key);
    if (via && !edge.via.includes(via)) edge.via.push(via);
    edge.count += 1;
  }
  return [...byTarget.values()];
}

function mergeEdgeLists(lists) {
  const merged = new Map();
  for (const list of lists) {
    for (const e of list) {
      const k = `${e.soft ? 's' : 'h'}|${e.to}`;
      const prev = merged.get(k);
      if (!prev) {
        merged.set(k, { ...e, keys: [...e.keys], via: [...e.via] });
        continue;
      }
      prev.count += e.count;
      for (const key of e.keys) if (!prev.keys.includes(key)) prev.keys.push(key);
      for (const v of e.via) if (!prev.via.includes(v)) prev.via.push(v);
    }
  }
  return [...merged.values()];
}

function scopeOfRegistryAsset(asset) {
  return classifyContentScope(asset);
}

/**
 * Build the graph.
 *
 * @param {object} input
 * @param {{ assets?: object[] }} input.registry normalized asset registry
 * @param {{ ownerId: string, json: unknown, via?: string }[]} [input.documents]
 *   parsed documents. `ownerId` is the registry asset id (or character / animation id) the document
 *   belongs to. Several documents can share an owner (a skybox and its sky scene).
 * @param {{ id: string, name?: string, json: unknown }[]} [input.characters]
 * @param {{ id: string, name?: string, json: unknown }[]} [input.animations]
 * @param {unknown} [input.gameSettings] raw `game-settings.json`
 * @param {{ id: string, reason: string }[]} [input.unreadable] documents that could not be read
 */
export function buildDependencyGraph({
  registry,
  documents = [],
  characters = [],
  animations = [],
  gameSettings = null,
  unreadable = [],
} = {}) {
  const assets = Array.isArray(registry?.assets) ? registry.assets : [];
  const nodes = [];
  const nodeIds = new Set();
  const addNode = (node) => {
    if (!node.id || nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  for (const a of assets) {
    addNode({
      id: a.id,
      kind: a.kind,
      name: a.name || a.id,
      scope: scopeOfRegistryAsset(a),
      folder: a.folder || '',
      ...(a.kind === 'level' && a.meta?.levelFile ? { file: String(a.meta.levelFile) } : {}),
      ...(a.kind === 'material' && a.meta?.parentId ? { isInstance: true } : {}),
    });
  }
  for (const c of characters) {
    addNode({
      id: c.id, kind: NODE_KIND.character, name: c.name || c.id, scope: 'project', folder: '',
    });
  }
  for (const a of animations) {
    addNode({
      id: a.id, kind: NODE_KIND.animation, name: a.name || a.id, scope: 'project', folder: '',
    });
  }
  const hasSettings = gameSettings && typeof gameSettings === 'object';
  if (hasSettings) {
    addNode({
      id: GAME_SETTINGS_NODE_ID, kind: NODE_KIND.settings, name: 'Game Settings', scope: 'project', folder: '',
    });
  }

  const docsByOwner = new Map();
  const addDoc = (ownerId, json, via = '') => {
    if (!docsByOwner.has(ownerId)) docsByOwner.set(ownerId, []);
    docsByOwner.get(ownerId).push({ json, via });
  };
  for (const d of documents) addDoc(d.ownerId, d.json, d.via || '');
  for (const c of characters) addDoc(c.id, c.json);
  for (const a of animations) addDoc(a.id, a.json);

  const kindOf = new Map(nodes.map((n) => [n.id, n.kind]));
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const rawByOwner = new Map();

  for (const node of nodes) {
    const lists = [];
    const docLists = (docsByOwner.get(node.id) || []).map(
      ({ json, via }) => aggregateRefs(
        extractAssetReferences(json, { ownerId: node.id, ownerKind: node.kind }),
        via,
      ),
    );
    lists.push(...docLists);
    const docHard = new Set(docLists.flat().filter((e) => !e.soft).map((e) => e.to));

    // Registry `meta` repeats some document fields (a skybox's image, a material's parent). Keep its
    // soft provenance always; keep its hard references only when no document already supplied them.
    const asset = assetById.get(node.id);
    if (asset?.meta && typeof asset.meta === 'object') {
      const metaEdges = aggregateRefs(
        extractAssetReferences(asset.meta, { ownerId: node.id, ownerKind: node.kind }),
      ).filter((e) => e.soft || !docHard.has(e.to));
      lists.push(metaEdges);
    }
    rawByOwner.set(node.id, mergeEdgeLists(lists));
  }

  if (hasSettings) {
    const startingMap = normalizeStartingMapRef(gameSettings.startingMap);
    if (startingMap) {
      const wanted = startingMap.toLowerCase();
      const level = nodes.find((n) => n.kind === 'level' && n.file && n.file.toLowerCase() === wanted);
      rawByOwner.set(GAME_SETTINGS_NODE_ID, [{
        to: level ? level.id : `level-file:${startingMap}`,
        soft: false,
        keys: ['startingMap'],
        count: 1,
        via: [],
      }]);
    }
  }

  // A skybox points at its sky scene by file name; the scene is a level-format document that the
  // server attaches to the skybox as a `via: 'sky scene'` document, so no extra node is needed.
  const edges = [];
  for (const [from, list] of rawByOwner) {
    for (const e of list) {
      edges.push({
        from,
        to: e.to,
        soft: e.soft,
        keys: e.keys,
        count: e.count,
        ...(e.via.length ? { via: e.via } : {}),
        ...(kindOf.has(e.to) ? {} : { missing: true }),
      });
    }
  }
  return { nodes, edges, unreadable: unreadable.map((u) => ({ id: u.id, reason: String(u.reason || '') })) };
}

/**
 * Replace one owner's outgoing references with the live document (the open level, edited but not
 * saved). Returns a new graph; the input is untouched.
 */
export function withDocumentOverride(graph, { ownerId, ownerKind = '', json, via = '' }) {
  const known = new Set(graph.nodes.map((n) => n.id));
  const fresh = aggregateRefs(extractAssetReferences(json, { ownerId, ownerKind }), via);
  const kept = graph.edges.filter((e) => e.from !== ownerId);
  const added = fresh.map((e) => ({
    from: ownerId,
    to: e.to,
    soft: e.soft,
    keys: e.keys,
    count: e.count,
    ...(e.via.length ? { via: e.via } : {}),
    ...(known.has(e.to) ? {} : { missing: true }),
  }));
  return { ...graph, edges: [...kept, ...added] };
}

/** Entry points are used by being opened / launched, not by another asset referencing them. */
export const ENTRY_POINT_KINDS = Object.freeze(['level', 'settings', 'controller', 'timeline']);

/**
 * Query layer over a graph. Cheap to build; build one per graph and reuse it.
 */
export function createDependencyIndex(graph) {
  const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
  const outgoing = new Map();
  const incoming = new Map();
  for (const e of graph.edges) {
    if (!outgoing.has(e.from)) outgoing.set(e.from, []);
    outgoing.get(e.from).push(e);
    if (!incoming.has(e.to)) incoming.set(e.to, []);
    incoming.get(e.to).push(e);
  }

  const wrap = (e, otherId) => ({
    id: otherId,
    node: nodeById.get(otherId) || null,
    soft: Boolean(e.soft),
    missing: Boolean(e.missing),
    keys: e.keys,
    labels: e.keys.map(referenceKeyLabel),
    count: e.count,
    via: e.via || [],
  });

  const index = {
    graph,
    node: (id) => nodeById.get(id) || null,
    nodes: () => graph.nodes,

    /** What `id` uses. Missing targets are included with `missing: true` and `node: null`. */
    dependenciesOf(id, { includeSoft = true } = {}) {
      return (outgoing.get(id) || [])
        .filter((e) => includeSoft || !e.soft)
        .map((e) => wrap(e, e.to));
    },

    /** What uses `id`. */
    referencersOf(id, { includeSoft = true } = {}) {
      return (incoming.get(id) || [])
        .filter((e) => includeSoft || !e.soft)
        .map((e) => wrap(e, e.from));
    },

    /** Number of distinct assets that use `id` (hard references only unless asked). */
    usageCount(id, { includeSoft = false } = {}) {
      return index.referencersOf(id, { includeSoft }).length;
    },

    /** Total places `id` is referenced from (a material on 40 walls is 40 sites, 1 asset). */
    usageSites(id, { includeSoft = false } = {}) {
      return index.referencersOf(id, { includeSoft }).reduce((n, r) => n + r.count, 0);
    },

    /** References from `id` to assets that do not exist. */
    missingOf(id) {
      return index.dependenciesOf(id).filter((d) => d.missing);
    },

    /** Every missing reference in the project: `{ from, node, to, keys, labels, count, soft }`. */
    allMissing() {
      return graph.edges
        .filter((e) => e.missing)
        .map((e) => ({
          from: e.from,
          node: nodeById.get(e.from) || null,
          to: e.to,
          soft: Boolean(e.soft),
          keys: e.keys,
          labels: e.keys.map(referenceKeyLabel),
          count: e.count,
        }));
    },

    /**
     * Everything reachable from `rootIds` through hard references (what must ship with them).
     * Ids that are not in the graph are returned in `missing`.
     */
    closure(rootIds, { includeSoft = false } = {}) {
      const ids = new Set();
      const missing = new Set();
      const stack = [...rootIds];
      while (stack.length) {
        const id = stack.pop();
        if (ids.has(id) || missing.has(id)) continue;
        if (!nodeById.has(id)) { missing.add(id); continue; }
        ids.add(id);
        for (const e of outgoing.get(id) || []) {
          if (e.soft && !includeSoft) continue;
          stack.push(e.to);
        }
      }
      return { ids, missing: [...missing] };
    },

    /**
     * Assets nothing uses. Entry points (levels, Game Settings, controllers, timelines) are never
     * reported. By default only Project Content is considered: Engine Content is a shared library
     * that a project is not expected to reference fully.
     */
    unused({ scope = 'project', kinds = null } = {}) {
      return graph.nodes.filter((n) => {
        if (ENTRY_POINT_KINDS.includes(n.kind)) return false;
        if (scope && n.scope !== scope) return false;
        if (kinds && !kinds.includes(n.kind)) return false;
        return index.usageCount(n.id) === 0;
      });
    },

    /**
     * What breaks if `ids` are deleted together: assets OUTSIDE the set that still reference them.
     * References between members of the set do not count (deleting a folder removes both ends).
     */
    deleteImpact(ids) {
      const gone = new Set(ids);
      const items = [];
      for (const id of gone) {
        const hard = index.referencersOf(id, { includeSoft: false }).filter((r) => !gone.has(r.id));
        if (hard.length) items.push({ id, node: nodeById.get(id) || null, referencers: hard });
      }
      const sites = items.reduce((n, it) => n + it.referencers.reduce((m, r) => m + r.count, 0), 0);
      return { items, referencedCount: items.length, sites };
    },

    /**
     * Engine Content must not depend on Project Content (Engine ships with the tool). Reports hard
     * references that cross from an engine asset to a project asset.
     */
    scopeViolations() {
      const out = [];
      for (const e of graph.edges) {
        if (e.soft || e.missing) continue;
        const from = nodeById.get(e.from);
        const to = nodeById.get(e.to);
        if (from?.scope === 'engine' && to?.scope === 'project') {
          out.push({ from: from.id, fromName: from.name, to: to.id, toName: to.name, keys: e.keys });
        }
      }
      return out;
    },

    /** Count of nodes per kind and of hard / soft / missing edges: used by the summary line. */
    summary() {
      const byKind = {};
      for (const n of graph.nodes) byKind[n.kind] = (byKind[n.kind] || 0) + 1;
      return {
        nodes: graph.nodes.length,
        byKind,
        edges: graph.edges.length,
        missing: graph.edges.filter((e) => e.missing).length,
        unreadable: graph.unreadable?.length || 0,
      };
    },
  };
  return index;
}

/**
 * Everything the Find References window shows for one asset, in display order: hard users first
 * (then provenance), most-used first, then by name.
 */
export function nodeReport(index, id) {
  const node = index.node(id);
  const byUse = (a, b) => (
    Number(a.soft) - Number(b.soft)
    || b.count - a.count
    || String(a.node?.name || a.id).localeCompare(String(b.node?.name || b.id))
  );
  const deps = index.dependenciesOf(id);
  const uses = deps.filter((d) => !d.missing).sort(byUse);
  const missing = deps.filter((d) => d.missing).sort(byUse);
  const usedBy = index.referencersOf(id).sort(byUse);
  const entry = node ? ENTRY_POINT_KINDS.includes(node.kind) : false;
  const scopeWarnings = node?.scope === 'engine'
    ? uses.filter((d) => !d.soft && d.node?.scope === 'project')
    : [];
  return {
    id,
    node,
    usedBy,
    uses,
    missing,
    scopeWarnings,
    usageCount: index.usageCount(id),
    usageSites: index.usageSites(id),
    // An entry point (level, controller…) is used by being opened, so it is never "unused".
    unused: Boolean(node) && !entry && index.usageCount(id) === 0,
  };
}

/** Plain-language summary for a delete confirmation. Empty string when nothing is referenced. */
export function describeDeleteImpact(impact, { limit = 5 } = {}) {
  if (!impact || !impact.referencedCount) return '';
  const lines = [];
  for (const item of impact.items.slice(0, limit)) {
    const who = item.referencers.slice(0, 3)
      .map((r) => r.node?.name || r.id).join(', ');
    const more = item.referencers.length > 3 ? ` and ${item.referencers.length - 3} more` : '';
    lines.push(`• ${item.node?.name || item.id} is used by ${who}${more}`);
  }
  if (impact.items.length > limit) lines.push(`• …and ${impact.items.length - limit} more referenced assets`);
  return lines.join('\n');
}
