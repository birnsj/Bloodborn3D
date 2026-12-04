/**
 * Editor-only workspace checklist. Not level data.
 *   Project tasks → `.editor-local/project-checklist.json` (this workspace, git-tracked).
 *   Panel prefs   → `.editor-local/checklists.json` (visible, size).
 * Level tasks are separate: see levelChecklistApi.js (sidecar next to each level).
 */
import { normalizeChecklistItems } from '../../core/checklistItems.js';

export { createChecklistItem, normalizeChecklistItem, normalizeChecklistItems } from '../../core/checklistItems.js';

export const CHECKLISTS_SCHEMA_VERSION = 2;
export const CHECKLIST_WIDTH_DEFAULT = 280;
export const CHECKLIST_HEIGHT_DEFAULT = 360;
export const CHECKLIST_WIDTH_MIN = 200;
export const CHECKLIST_WIDTH_MAX = 640;
export const CHECKLIST_HEIGHT_MIN = 180;
export const CHECKLIST_HEIGHT_MAX = 720;

/** Legacy uniform scale → pixel size (old default width/height). */
const LEGACY_BASE_W = 268;
const LEGACY_BASE_H = 320;

export function clampChecklistWidth(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return CHECKLIST_WIDTH_DEFAULT;
  return Math.min(CHECKLIST_WIDTH_MAX, Math.max(CHECKLIST_WIDTH_MIN, Math.round(n)));
}

export function clampChecklistHeight(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return CHECKLIST_HEIGHT_DEFAULT;
  return Math.min(CHECKLIST_HEIGHT_MAX, Math.max(CHECKLIST_HEIGHT_MIN, Math.round(n)));
}

function sizeFromLegacyScale(scale) {
  const n = Number(scale);
  if (!Number.isFinite(n) || n <= 0) return null;
  return {
    w: clampChecklistWidth(LEGACY_BASE_W * n),
    h: clampChecklistHeight(LEGACY_BASE_H * n),
  };
}

/** Workspace doc: prefs + Project tasks. Level tasks are not part of this doc. */
export function normalizeChecklistsDoc(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasW = Number.isFinite(Number(src.w));
  const hasH = Number.isFinite(Number(src.h));
  const legacy = (!hasW || !hasH) ? sizeFromLegacyScale(src.scale) : null;

  return {
    schemaVersion: CHECKLISTS_SCHEMA_VERSION,
    /** When false, the floating checklist panel stays closed. */
    visible: src.visible === true,
    /** Panel size in CSS px; corner resize. Larger = more content visible. */
    w: clampChecklistWidth(hasW ? src.w : (legacy?.w ?? CHECKLIST_WIDTH_DEFAULT)),
    h: clampChecklistHeight(hasH ? src.h : (legacy?.h ?? CHECKLIST_HEIGHT_DEFAULT)),
    /** Workspace / project tasks — stored in project-checklist.json */
    project: normalizeChecklistItems(src.project),
  };
}

export function checklistsVisible(doc) {
  return normalizeChecklistsDoc(doc).visible === true;
}

export function setChecklistsVisible(doc, visible) {
  const next = normalizeChecklistsDoc(doc);
  next.visible = Boolean(visible);
  return next;
}

export function checklistsSize(doc) {
  const n = normalizeChecklistsDoc(doc);
  return { w: n.w, h: n.h };
}

export function setChecklistsSize(doc, size = {}) {
  const next = normalizeChecklistsDoc(doc);
  if (size.w != null) next.w = clampChecklistWidth(size.w);
  if (size.h != null) next.h = clampChecklistHeight(size.h);
  return next;
}

export function projectItems(doc) {
  return normalizeChecklistsDoc(doc).project;
}

export function setProjectItems(doc, items) {
  const next = normalizeChecklistsDoc(doc);
  next.project = normalizeChecklistItems(items);
  return next;
}

export function patchChecklistItem(items, id, partial) {
  return normalizeChecklistItems(
    (items || []).map((item) => (item.id === id ? { ...item, ...partial, id } : item)),
  );
}

export function removeChecklistItem(items, id) {
  return normalizeChecklistItems((items || []).filter((item) => item.id !== id));
}

/** Prefs-only slice written to checklists.json */
export function checklistsPrefsSlice(doc) {
  const n = normalizeChecklistsDoc(doc);
  return {
    schemaVersion: CHECKLISTS_SCHEMA_VERSION,
    visible: n.visible,
    w: n.w,
    h: n.h,
  };
}

/** Project items file payload */
export function projectChecklistFile(doc) {
  return {
    schemaVersion: 1,
    items: projectItems(doc),
  };
}

/** Assemble workspace doc from split files (+ optional legacy monolith). */
export function assembleChecklistsDoc({
  prefs = {},
  projectFile = {},
  legacy = null,
} = {}) {
  const fromLegacy = legacy && typeof legacy === 'object' ? legacy : null;
  const prefsSrc = prefs && typeof prefs === 'object' ? prefs : {};
  const projectSrc = projectFile && typeof projectFile === 'object' ? projectFile : {};

  const project = Array.isArray(projectSrc.items)
    ? projectSrc.items
    : (Array.isArray(prefsSrc.project) ? prefsSrc.project : (fromLegacy?.project || []));

  return normalizeChecklistsDoc({
    visible: prefsSrc.visible ?? fromLegacy?.visible,
    w: prefsSrc.w ?? fromLegacy?.w,
    h: prefsSrc.h ?? fromLegacy?.h,
    scale: prefsSrc.scale ?? fromLegacy?.scale,
    project,
  });
}
