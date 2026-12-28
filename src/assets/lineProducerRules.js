/**
 * Project-specific Line Producer organization rules.
 * Defaults are editable starter conventions, not mandatory names.
 */
import { isValidFolderName, normalizeFolderPath } from './contentFolders.js';
import { isUnderEngineContent, PROJECT_CONTENT_ROOT } from './projectEngineContent.js';
import { LINE_PRODUCER_KINDS } from './lineProducerScan.js';

export const LINE_PRODUCER_RULES_SCHEMA = 1;

export const LINE_PRODUCER_NAMING_FORMATS = Object.freeze([
  'preserve',
  'title',
  'pascal',
  'snake',
]);

export const LINE_PRODUCER_NAMING_FORMAT_LABELS = Object.freeze({
  preserve: 'Preserve existing capitalization',
  title: 'Title_Case',
  pascal: 'PascalCase',
  snake: 'snake_case',
});

export const LINE_PRODUCER_STARTER_PREFIXES = Object.freeze({
  texture: 'T_',
  mesh: 'SM_',
  material: 'M_',
  prefab: 'PF_',
  audio: 'S_',
  video: 'V_',
  particle: 'P_',
});

export const MAX_LINE_PRODUCER_NAME = 128;
export const MAX_LINE_PRODUCER_FOLDER = 180;

function defaultTypeRule(kind) {
  return {
    enabled: true,
    prefix: LINE_PRODUCER_STARTER_PREFIXES[kind] || '',
    suffix: '',
    destinationFolder: '',
    preserveFolder: true,
    namingFormat: 'preserve',
    numbering: { enabled: false, pad: 2, start: 1 },
  };
}

export function defaultLineProducerRules() {
  const types = {};
  for (const kind of LINE_PRODUCER_KINDS) types[kind] = defaultTypeRule(kind);
  return {
    schemaVersion: LINE_PRODUCER_RULES_SCHEMA,
    types,
    subfolders: {
      byTag: false,
      byKind: false,
      byProvider: false,
      byMetadata: false,
    },
  };
}

function clampPad(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 2;
  return Math.min(6, Math.max(1, Math.round(n)));
}

function clampStart(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.max(0, Math.round(n));
}

export function normalizeAffix(value) {
  return String(value ?? '').replace(/[/\\]/g, '').trim();
}

function normalizeTypeRule(kind, raw) {
  const base = defaultTypeRule(kind);
  const src = raw && typeof raw === 'object' ? raw : {};
  const format = LINE_PRODUCER_NAMING_FORMATS.includes(src.namingFormat)
    ? src.namingFormat
    : base.namingFormat;
  return {
    enabled: src.enabled !== false,
    prefix: src.prefix == null ? base.prefix : normalizeAffix(src.prefix),
    suffix: src.suffix == null ? base.suffix : normalizeAffix(src.suffix),
    destinationFolder: String(src.destinationFolder || '').trim(),
    preserveFolder: src.preserveFolder !== false,
    namingFormat: format,
    numbering: {
      enabled: src.numbering?.enabled === true,
      pad: clampPad(src.numbering?.pad ?? base.numbering.pad),
      start: clampStart(src.numbering?.start ?? base.numbering.start),
    },
  };
}

export function normalizeLineProducerRules(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const types = {};
  for (const kind of LINE_PRODUCER_KINDS) {
    types[kind] = normalizeTypeRule(kind, src.types?.[kind]);
  }
  return {
    schemaVersion: LINE_PRODUCER_RULES_SCHEMA,
    types,
    subfolders: {
      byTag: src.subfolders?.byTag === true,
      byKind: src.subfolders?.byKind === true,
      byProvider: src.subfolders?.byProvider === true,
      byMetadata: src.subfolders?.byMetadata === true,
    },
  };
}

export function validateLineProducerFolder(folder) {
  const path = normalizeFolderPath(folder);
  if (!path) return { ok: false, error: 'Enter a Project Content folder.' };
  if (path.length > MAX_LINE_PRODUCER_FOLDER) {
    return { ok: false, error: `Folder path must be ${MAX_LINE_PRODUCER_FOLDER} characters or fewer.` };
  }
  if (isUnderEngineContent(path)) {
    return { ok: false, error: 'Engine Content cannot be a destination.' };
  }
  if (path !== PROJECT_CONTENT_ROOT && !path.startsWith(`${PROJECT_CONTENT_ROOT}/`)) {
    return { ok: false, error: 'Destination must stay under Project Content.' };
  }
  const parts = path.split('/');
  for (const part of parts) {
    if (part === PROJECT_CONTENT_ROOT) continue;
    if (!isValidFolderName(part)) {
      return { ok: false, error: `Invalid folder name: ${part}` };
    }
  }
  return { ok: true, folder: path };
}
