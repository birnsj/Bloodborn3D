/**
 * Play controller assets for the Content Browser + Characters default setup.
 * Engine-neutral descriptors — mirror PLAY_CONTROLLER_IDS (not Three.js classes).
 * Files live at Controllers/controller_<id>.json under public/assets.
 * Built-ins and user-created controllers store play + pawn (collision hierarchy).
 */

import {
  PLAY_CONTROLLER_DESCRIPTIONS,
  PLAY_CONTROLLER_IDS,
  PLAY_CONTROLLER_LABELS,
  DEFAULT_WORLD_PLAY,
  normalizeWorldPlay,
  normalizePlayControllerId,
} from '../core/worldPlay.js';
import {
  createDefaultPlayerPawnHierarchy,
  normalizePlayerPawnHierarchy,
} from '../characters/playerPawnHierarchy.js';
import { CONTROLLER_SCHEMA_VERSION } from './assetDiskLayout.js';

import { ENGINE_CONTENT_ROOT } from './projectEngineContent.js';

/** Keep literal to avoid circular import with AssetRegistry. */
const KIND_CONTROLLER = 'controller';

export const PLAY_CONTROLLER_FOLDER = `${ENGINE_CONTENT_ROOT}/Controllers`;

export const PLAY_CONTROLLER_PREVIEW_COLORS = Object.freeze({
  firstPerson: '#5cb8ff',
  thirdPerson: '#ff9a4a',
  isometric: '#6bcf7a',
});

export const DEFAULT_CONTROLLER_ASSET_ID = 'controller_firstPerson';

/** Stable asset id for a built-in play controller mode. */
export function playControllerAssetId(controllerId) {
  return `controller_${controllerId}`;
}

export function playControllerRelPath(controllerId) {
  return `${PLAY_CONTROLLER_FOLDER}/${playControllerAssetId(controllerId)}.json`;
}

export function isBuiltinControllerAssetId(id) {
  return PLAY_CONTROLLER_IDS.some((cid) => playControllerAssetId(cid) === id);
}

function newControllerAssetId() {
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `controller_${suffix}`;
}

/** Registry meta mirrored onto AssetRegistry entries. */
export function playControllerRegistryMeta(definition) {
  const def = normalizePlayControllerDefinition(definition);
  return {
    builtin: Boolean(def.builtin),
    controllerId: def.controllerId,
    description: def.description,
    previewColor: def.previewColor,
  };
}

/**
 * Normalize a controller JSON document (built-in or user-created).
 * @param {unknown} raw
 */
export function normalizePlayControllerDefinition(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const controllerId = normalizePlayControllerId(src.controllerId || src.controller);
  const id = String(src.id || playControllerAssetId(controllerId)).trim()
    || playControllerAssetId(controllerId);
  const builtin = src.builtin === true || isBuiltinControllerAssetId(id);
  const name = String(src.name || PLAY_CONTROLLER_LABELS[controllerId] || 'Controller').trim()
    || 'Controller';
  const description = src.description != null
    ? String(src.description)
    : (PLAY_CONTROLLER_DESCRIPTIONS[controllerId] || '');
  const previewColor = String(
    src.previewColor || PLAY_CONTROLLER_PREVIEW_COLORS[controllerId] || '#8a9099',
  );
  const play = normalizeWorldPlay({
    ...DEFAULT_WORLD_PLAY,
    ...(src.play && typeof src.play === 'object' ? src.play : {}),
    controller: controllerId,
  });
  const pawn = normalizePlayerPawnHierarchy(src.pawn);
  const now = Date.now();
  return {
    schemaVersion: CONTROLLER_SCHEMA_VERSION,
    id,
    controllerId,
    name,
    description,
    previewColor,
    builtin,
    play,
    pawn,
    createdAt: Number.isFinite(Number(src.createdAt)) ? Number(src.createdAt) : now,
    updatedAt: Number.isFinite(Number(src.updatedAt)) ? Number(src.updatedAt) : now,
  };
}

/** Engine-neutral JSON document written under Controllers/ for a built-in mode. */
export function playControllerDefinition(controllerId) {
  const id = normalizePlayControllerId(controllerId);
  return normalizePlayControllerDefinition({
    id: playControllerAssetId(id),
    controllerId: id,
    name: PLAY_CONTROLLER_LABELS[id] || id,
    description: PLAY_CONTROLLER_DESCRIPTIONS[id] || '',
    previewColor: PLAY_CONTROLLER_PREVIEW_COLORS[id] || '#8a9099',
    builtin: true,
    play: { ...DEFAULT_WORLD_PLAY, controller: id },
    pawn: createDefaultPlayerPawnHierarchy(),
  });
}

/**
 * Create a user controller (clone of a mode with default pawn / play).
 * @param {{ name?: string, controllerId?: string, play?: object, pawn?: object, folder?: string }} [partial]
 */
export function createPlayControllerDefinition(partial = {}) {
  const src = partial && typeof partial === 'object' ? partial : {};
  const controllerId = normalizePlayControllerId(src.controllerId || 'firstPerson');
  const id = String(src.id || '').trim() || newControllerAssetId();
  return normalizePlayControllerDefinition({
    ...src,
    id,
    controllerId,
    name: src.name || 'New Controller',
    description: src.description ?? '',
    previewColor: src.previewColor || PLAY_CONTROLLER_PREVIEW_COLORS[controllerId] || '#8a9099',
    builtin: false,
    play: src.play || { ...DEFAULT_WORLD_PLAY, controller: controllerId },
    pawn: src.pawn || createDefaultPlayerPawnHierarchy(),
  });
}

/** Payload for duplicating an existing controller definition. */
export function playControllerDefinitionForDuplicate(source) {
  const def = normalizePlayControllerDefinition(source);
  return createPlayControllerDefinition({
    name: `${def.name} Copy`,
    controllerId: def.controllerId,
    description: def.description,
    previewColor: def.previewColor,
    play: def.play,
    pawn: def.pawn,
  });
}

/** @returns {string|null} play mode id (firstPerson / thirdPerson / isometric) */
export function controllerIdFromAsset(asset) {
  if (!asset) return null;
  const fromMeta = asset.meta?.controllerId || asset.meta?.controller;
  if (PLAY_CONTROLLER_IDS.includes(fromMeta)) return fromMeta;
  const fromDef = asset.controllerId;
  if (PLAY_CONTROLLER_IDS.includes(fromDef)) return fromDef;
  const id = String(asset.id || '');
  if (id.startsWith('controller_')) {
    const rest = id.slice('controller_'.length);
    if (PLAY_CONTROLLER_IDS.includes(rest)) return rest;
  }
  return null;
}

export function isPlayControllerAsset(asset) {
  return Boolean(
    asset
    && (asset.kind === KIND_CONTROLLER || asset.type === KIND_CONTROLLER)
    && controllerIdFromAsset(asset),
  );
}

/** Built-in registry entries for the three Play controllers. */
export function listBuiltinPlayControllerEntries(now = Date.now()) {
  return PLAY_CONTROLLER_IDS.map((controllerId) => {
    const def = playControllerDefinition(controllerId);
    return {
      id: def.id,
      kind: KIND_CONTROLLER,
      name: def.name,
      folder: PLAY_CONTROLLER_FOLDER,
      path: playControllerRelPath(controllerId),
      originalName: `${def.id}.json`,
      tags: ['controller', 'play', controllerId],
      meta: playControllerRegistryMeta(def),
      createdAt: now,
      updatedAt: now,
    };
  });
}

/**
 * Ensure Controllers folder assets exist on every registry normalize.
 * Built-ins win over duplicates with the same id. User-created controllers
 * with a valid mode id are kept.
 */
export function ensurePlayControllerAssets(registry) {
  const builtins = listBuiltinPlayControllerEntries();
  const byId = new Map((registry?.assets || []).map((a) => [a.id, a]));
  for (const entry of builtins) {
    const prev = byId.get(entry.id);
    if (prev) {
      byId.set(entry.id, {
        ...entry,
        // path/folder are fixed (the runtime loads these URLs); a rename is the user's to keep.
        name: String(prev.name || '').trim() || entry.name,
        createdAt: prev.createdAt || entry.createdAt,
        updatedAt: prev.updatedAt || entry.updatedAt,
        path: entry.path,
        folder: entry.folder,
        meta: { ...entry.meta, ...(prev.meta || {}), builtin: true, controllerId: entry.meta.controllerId },
      });
    } else {
      byId.set(entry.id, entry);
    }
  }
  for (const [id, entry] of [...byId.entries()]) {
    if (entry?.kind !== KIND_CONTROLLER) continue;
    if (entry.meta?.builtin || isBuiltinControllerAssetId(id)) continue;
    const cid = controllerIdFromAsset(entry);
    if (!cid) {
      byId.delete(id);
    }
  }
  return {
    ...registry,
    assets: [...byId.values()],
  };
}
