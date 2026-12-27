/**
 * Dependency-based game packaging: decides which files a shipped game needs.
 *
 * Pure and engine-neutral (no fs, no Three.js): it takes the asset dependency index, the registry and a
 * `fileInfo(relPath)` callback, and returns a plan. `scripts/package-game.mjs` turns the plan into files.
 * Nothing here reads or writes the project; the plan is derived every time, never stored.
 *
 * What is included, and why every file carries a reason:
 *  - entry levels (explicit `--entry`, else the Game Settings Starting Map)
 *  - the hard-reference closure of those levels (materials, textures, meshes, prefabs, characters,
 *    animations, skyboxes, particles, lensflares, audio ...). Soft references (provenance) are not shipped.
 *  - explicit includes, for content a level spawns or loads without a static reference
 *  - the built-in Play controllers, the default bullet hit decals and hit particles, and the runtime decoders / fonts the engine fetches by fixed URL
 * Editor-only content (previews, dev/fixture/original folders, credentials, staging, temp files) is never
 * included, and a reference that lands in one of those is an error, not a silent omission.
 */

import { DEFAULT_HIT_DECAL_MATERIAL_IDS } from '../materials/hitDecalDefaults.js';
import {
  DEFAULT_ENEMY_MATERIAL_ID,
  DEFAULT_HIT_PARTICLE_ASSET_IDS,
  DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS,
} from '../materials/hitParticleDefaults.js';
import { PISTOL_FIRE_SOUND_ID, PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../prefabs/weaponPrefab.js';

/** Controllers the runtime falls back to by mode id; always shipped (tiny JSON). */
export const BUILTIN_CONTROLLER_IDS = Object.freeze(['controller_firstPerson', 'controller_thirdPerson', 'controller_isometric']);

/** Fetched by fixed URL, not through an asset id. Relative to `public/`. */
export const RUNTIME_STATIC_PREFIXES = Object.freeze([
  { prefix: 'vendor/draco/', reason: 'runtime decoder: Draco meshes' },
  { prefix: 'vendor/basis/', reason: 'runtime decoder: KTX2 / Basis textures' },
  { prefix: 'vendor/meshopt/', reason: 'runtime decoder: meshopt meshes' },
  { prefix: 'assets/fonts/', reason: 'runtime font for 3D text primitives' },
]);

/** Files inside the always-shipped prefixes that are documentation, not runtime. */
const RUNTIME_STATIC_SKIP = /(?:^|\/)(?:README(?:\.[a-z]+)?|LICENSE(?:\.[a-z]+)?)$/i;

/** Folders (relative to public/) that are development only: the build's own prune list plus editor previews. */
const DEV_PREFIXES = ['dev/', 'assets/fixtures/', 'assets/meshes/originals/', 'assets/previews/', 'characters/maps/'];

const SECRET_NAME = /(?:credential|secret|token|password|passwd|api[-_]?key|\.env(?:\.|$)|\.pem$|\.key$|\.pfx$|oauth)/i;
const STAGING_OR_TEMP = /(?:-staging(?:\/|$)|\.tmp$|\.bak$|\.log$|~$|thumbs\.db$|\.ds_store$)/i;

/**
 * Normalise a registry/asset path and reject anything that could leave the content root.
 * @returns {{ ok: true, rel: string } | { ok: false, reason: string }}
 */
export function checkPackagePath(raw) {
  let p = String(raw ?? '').replace(/\\/g, '/');
  if (!p) return { ok: false, reason: 'empty path' };
  if (p.includes('\0')) return { ok: false, reason: 'NUL byte in path' };
  if (/^[a-zA-Z]:/.test(p) || p.startsWith('/') || p.startsWith('//')) return { ok: false, reason: 'absolute path' };
  const parts = p.split('/');
  if (parts.some((s) => s === '..' )) return { ok: false, reason: 'path traversal' };
  p = parts.filter((s) => s && s !== '.').join('/');
  if (!p) return { ok: false, reason: 'empty path' };
  const segs = p.split('/');
  const lower = p.toLowerCase();
  const devPrefix = DEV_PREFIXES.find((d) => lower.startsWith(d));
  if (devPrefix) return { ok: false, reason: `development-only folder "${devPrefix}"` };
  if (segs.some((s) => s.toLowerCase() === '.editor-local')) return { ok: false, reason: 'editor-local data' };
  if (segs.some((s) => SECRET_NAME.test(s))) return { ok: false, reason: 'credential-like file name' };
  if (STAGING_OR_TEMP.test(p)) return { ok: false, reason: 'staging, temp or log file' };
  return { ok: true, rel: p };
}

/** Locale-independent ordering, so the same project packs to the same manifest on every machine. */
export const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function nameOf(index, id) {
  return index.node(id)?.name || id;
}

/** Shortest "why" chain from a root to `id`: [{ id, via }] where via is the reference label that led here. */
function chainTo(parents, id) {
  const chain = [];
  let cur = id;
  const guard = new Set();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    const p = parents.get(cur);
    chain.push({ id: cur, via: p?.via || null });
    cur = p?.from || null;
  }
  return chain.reverse();
}

/**
 * @param {object} args
 * @param {ReturnType<import('./assetDependencies.js').createDependencyIndex>} args.index
 * @param {{ assets: Array<{ id: string, kind: string, path?: string|null, folder?: string, meta?: object }> }} args.registry
 * @param {(rel: string) => ({ size: number } | null)} args.fileInfo  rel is relative to `public/`
 * @param {(prefix: string) => string[]} [args.listFiles] relative paths (to `public/`) under a prefix
 * @param {string[]} [args.entryLevels]   level name / id / file (explicit entry points)
 * @param {string|null} [args.startingMap] Game Settings Starting Map (used when no explicit entry)
 * @param {string[]} [args.includes]      asset / level / character / animation ids or level names
 * @param {string[]} [args.includeFolders] registry folder prefixes to include wholesale
 */
export function planGamePackage({
  index,
  registry,
  fileInfo,
  listFiles = () => [],
  entryLevels = [],
  startingMap = null,
  includes = [],
  includeFolders = [],
}) {
  const errors = [];
  const warnings = [];
  const regById = new Map((registry.assets || []).map((a) => [a.id, a]));
  const levels = index.nodes().filter((n) => n.kind === 'level');

  const findLevel = (ref) => {
    const want = String(ref || '').trim().toLowerCase().replace(/\.json$/, '');
    if (!want) return null;
    return levels.find((n) => [n.id, n.name, n.file].some((v) => String(v || '').toLowerCase().replace(/\.json$/, '') === want)) || null;
  };

  // ---- Roots ---------------------------------------------------------------------------------
  const roots = new Map(); // id -> reason
  const addRoot = (id, reason) => { if (!roots.has(id)) roots.set(id, reason); };

  const explicitEntries = entryLevels.length > 0;
  const entryRefs = explicitEntries ? entryLevels : (startingMap ? [startingMap] : []);
  if (!entryRefs.length) {
    errors.push('No entry level: pass --entry <level> or set Game Settings -> Starting Map.');
  }
  for (const ref of entryRefs) {
    const level = findLevel(ref);
    if (!level) {
      errors.push(`Entry level "${ref}" was not found.`);
      continue;
    }
    addRoot(level.id, explicitEntries ? `entry level (--entry ${ref})` : 'entry level (Game Settings Starting Map)');
  }
  if (explicitEntries && startingMap && !findLevel(startingMap)?.id) {
    warnings.push(`Starting Map "${startingMap}" does not exist; a player started without ?level= would fail.`);
  } else if (explicitEntries && startingMap) {
    const sm = findLevel(startingMap);
    if (sm && !roots.has(sm.id)) {
      warnings.push(`Starting Map "${startingMap}" is not packaged (not in --entry); a player started without ?level= will not find it. Add --entry ${startingMap.replace(/\.json$/, '')} to ship it.`);
    }
  }

  for (const raw of includes) {
    const ref = String(raw || '').trim();
    if (!ref) continue;
    if (index.node(ref)) { addRoot(ref, `explicit include (--include ${ref})`); continue; }
    const level = findLevel(ref);
    if (level) { addRoot(level.id, `explicit include (--include ${ref})`); continue; }
    errors.push(`--include "${ref}" is not a known asset id or level.`);
  }
  for (const rawPrefix of includeFolders) {
    const prefix = String(rawPrefix || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const hits = (registry.assets || []).filter((a) => a.folder === prefix || String(a.folder || '').startsWith(`${prefix}/`));
    if (!hits.length) errors.push(`--include-folder "${rawPrefix}" matches no registry assets.`);
    for (const a of hits) addRoot(a.id, `explicit folder include (--include-folder ${rawPrefix})`);
  }
  for (const id of BUILTIN_CONTROLLER_IDS) {
    if (index.node(id)) addRoot(id, 'required engine content: built-in Play controller');
  }
  for (const id of DEFAULT_HIT_DECAL_MATERIAL_IDS) {
    if (index.node(id)) addRoot(id, 'required engine content: default bullet hit decal');
  }
  for (const id of DEFAULT_HIT_PARTICLE_ASSET_IDS) {
    if (index.node(id)) addRoot(id, 'required engine content: default bullet hit particle');
  }
  for (const id of DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS) {
    if (index.node(id)) addRoot(id, 'required engine content: default enemy hit particle');
  }
  if (index.node(DEFAULT_ENEMY_MATERIAL_ID)) {
    addRoot(DEFAULT_ENEMY_MATERIAL_ID, 'required engine content: default enemy material');
  }
  for (const id of [WEAPON_PREFAB_ID, PISTOL_PREFAB_ID]) {
    if (index.node(id)) addRoot(id, 'required engine content: default Play weapon');
  }
  if (index.node(PISTOL_FIRE_SOUND_ID)) {
    addRoot(PISTOL_FIRE_SOUND_ID, 'required engine content: default Pistol fire sound');
  }

  // ---- Closure with parent pointers (for reasons) --------------------------------------------
  const parents = new Map();
  const seen = new Set();
  const order = [];
  const queue = [];
  for (const id of [...roots.keys()].sort()) { seen.add(id); queue.push(id); }
  const missing = [];
  for (let i = 0; i < queue.length; i += 1) {
    const id = queue[i];
    if (!index.node(id)) continue;
    order.push(id);
    const deps = index.dependenciesOf(id, { includeSoft: false })
      .slice()
      .sort((a, b) => byCodeUnit(a.id, b.id));
    for (const d of deps) {
      if (d.missing || !d.node) {
        missing.push({ from: id, fromName: nameOf(index, id), to: d.id, keys: d.labels });
        continue;
      }
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      parents.set(d.id, { from: id, via: d.labels.join(', ') });
      queue.push(d.id);
    }
  }

  const reasonFor = (id) => {
    if (roots.has(id)) return { reason: roots.get(id), chain: [] };
    const chain = chainTo(parents, id);
    const last = chain.at(-1);
    const prev = chain.at(-2);
    const rootId = chain[0]?.id;
    return {
      reason: `referenced by ${nameOf(index, prev.id)} [${prev.id}] (${last.via})`,
      chain: chain.map((c) => c.id),
      root: rootId,
    };
  };

  // ---- Files ---------------------------------------------------------------------------------
  const files = new Map(); // rel (under public/) -> entry
  const addFile = (rel, entry) => {
    const prev = files.get(rel);
    if (prev) { if (entry.assetId && !prev.assetIds.includes(entry.assetId)) prev.assetIds.push(entry.assetId); return; }
    files.set(rel, { path: rel, assetIds: entry.assetId ? [entry.assetId] : [], kind: entry.kind, reason: entry.reason, chain: entry.chain || [] });
  };
  const pathProblem = (id, rel, why) => errors.push(`${nameOf(index, id)} [${id}]: ${rel} cannot ship (${why}).`);

  const need = (id, rel, kind, reasonInfo) => {
    const safe = checkPackagePath(rel);
    if (!safe.ok) { pathProblem(id, rel, safe.reason); return; }
    if (!fileInfo(safe.rel)) {
      errors.push(`${nameOf(index, id)} [${id}]: file is missing on disk: public/${safe.rel}`);
      return;
    }
    addFile(safe.rel, { assetId: id, kind, reason: reasonInfo.reason, chain: reasonInfo.chain });
  };

  const registryIds = new Set();
  for (const id of order) {
    const node = index.node(id);
    const info = reasonFor(id);
    if (node.kind === 'character') {
      need(id, `characters/${id}.json`, 'character', info);
      const prefabRel = `characters/prefabs/prefab_${id}.json`;
      if (fileInfo(prefabRel)) {
        addFile(prefabRel, {
          assetId: id,
          kind: 'character-prefab',
          reason: `prefab of ${nameOf(index, id)} [${id}]`,
          chain: info.chain,
        });
      }
    } else if (node.kind === 'animation') {
      need(id, `animations/${id}.json`, 'animation', info);
    } else if (node.kind === 'settings') {
      need(id, 'assets/game-settings.json', 'settings', info);
    } else {
      const entry = regById.get(id);
      if (!entry) {
        errors.push(`${nameOf(index, id)} [${id}] is in the dependency graph but not in the registry.`);
        continue;
      }
      registryIds.add(id);
      // Skyboxes keep their whole definition in registry meta; others are one file.
      if (entry.path) need(id, `assets/${entry.path}`, node.kind, info);
      if (node.kind === 'skybox') {
        const scene = entry.meta?.skySceneLevel;
        if (typeof scene === 'string' && /^[A-Za-z0-9_-]+$/.test(scene)) {
          const rel = `assets/Engine Content/Skyboxes/${scene}.json`;
          if (fileInfo(rel)) addFile(rel, { assetId: id, kind: 'skybox-scene', reason: `sky scene of ${nameOf(index, id)} [${id}]`, chain: info.chain });
        }
      }
    }
  }

  // Game Settings is read by a player started without ?level=; ship it (tiny) even when only entries are explicit.
  if (!files.has('assets/game-settings.json') && fileInfo('assets/game-settings.json')) {
    addFile('assets/game-settings.json', { kind: 'settings', reason: 'runtime config: Game Settings (Starting Map for a player started without ?level=)' });
  }

  // Fixed-URL runtime files.
  for (const { prefix, reason } of RUNTIME_STATIC_PREFIXES) {
    for (const rel of listFiles(prefix)) {
      if (RUNTIME_STATIC_SKIP.test(rel)) continue;
      const safe = checkPackagePath(rel);
      if (safe.ok && fileInfo(safe.rel)) addFile(safe.rel, { kind: 'runtime-static', reason });
    }
  }

  // ---- Result --------------------------------------------------------------------------------
  const sortedFiles = [...files.values()].sort((a, b) => byCodeUnit(a.path, b.path)).map((f) => ({
    ...f,
    size: fileInfo(f.path)?.size ?? 0,
  }));
  const counts = {};
  for (const f of sortedFiles) counts[f.kind] = (counts[f.kind] || 0) + 1;

  const hardMissing = missing.map((m) => ({ ...m }));
  for (const m of hardMissing) {
    errors.push(`Missing reference: ${m.fromName} [${m.from}] -> ${m.to} (${m.keys.join(', ')})`);
  }

  return {
    roots: [...roots.entries()].sort((a, b) => byCodeUnit(a[0], b[0])).map(([id, reason]) => ({ id, name: nameOf(index, id), reason })),
    files: sortedFiles,
    registryIds: [...registryIds].sort(),
    counts,
    bytes: sortedFiles.reduce((n, f) => n + f.size, 0),
    missing: hardMissing,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}

/**
 * The registry written into a package: same shape, only the assets that ship. Everything else about the
 * document (folders, libraries) is kept so the player's `normalizeRegistry` behaves exactly as before.
 */
export function filterRegistryForPackage(registry, registryIds) {
  const keep = new Set(registryIds);
  return { ...registry, assets: (registry.assets || []).filter((a) => keep.has(a.id)) };
}
