/**
 * Deterministic Line Producer naming helpers. Model calls live in lineProducerAi.js.
 */
import { normalizeAffix } from './lineProducerRules.js';

const GENERIC_TAGS = new Set([
  'openart', 'meshy', 'tripo', 'elevenlabs', 'ai-generated', 'particle', 'sample',
  'texture', 'mesh', 'material', 'prefab', 'audio', 'video', 'rigged', 'flipbook',
  'verify', 'cc0', 'environment', 'hdri',
]);

const GENERIC_WORDS = new Set([
  'untitled', 'unnamed', 'asset', 'texture', 'image', 'mesh', 'model', 'material',
  'prefab', 'audio', 'sound', 'video', 'particle', 'new', 'copy', 'generated',
  'output', 'export', 'render', 'result', 'download', 'file', 'img', 'frame',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH_RE = /^[0-9a-f]{8,}$/i;
const TASK_RE = /^(tex|mesh|mat|pf|aud|vid|fx|stg|mrg|op)_[0-9a-z]{6,}$/i;

// Only real file extensions: "Dr.Strange" and "Wall 2.5m" are names, not files.
const FILE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|bmp|tga|tiff?|hdr|exr|ktx2?|glb|gltf|fbx|obj|stl|dae|usdz?|mp3|wav|ogg|m4a|flac|mp4|webm|mov|json)$/i;
const NOT_WORD_RE = /[^\p{L}\p{M}\p{N}]+/u;

export function stripExtension(name) {
  return String(name || '').replace(FILE_EXTENSION_RE, '');
}

export function isGenericAssetLabel(value, assetId = '') {
  const raw = stripExtension(String(value || '').trim());
  if (!raw) return true;
  const lower = raw.toLowerCase();
  if (assetId && lower === String(assetId).toLowerCase()) return true;
  if (UUID_RE.test(raw) || HASH_RE.test(raw) || TASK_RE.test(raw)) return true;
  if (/^(meshy|tripo|openart|elevenlabs)[_-]/i.test(raw)) return true;
  const words = lower.split(NOT_WORD_RE).filter(Boolean);
  if (!words.length) return true;
  if (words.every((word) => GENERIC_WORDS.has(word) || /^\d+$/.test(word))) return true;
  if (/^(image|img|texture|tex|mesh|asset)[_-]?\d+$/i.test(raw)) return true;
  return false;
}

function wordsOf(value) {
  return stripExtension(value)
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .split(NOT_WORD_RE)
    .filter(Boolean);
}

/** Inner capitals stay ("IPhone", "01Png"): lowering them would rename again on the next pass. */
function capitalize(word) {
  const rest = word.slice(1);
  const mixed = /\p{Lu}/u.test(rest) && /\p{Ll}/u.test(rest);
  return word.charAt(0).toUpperCase() + (mixed ? rest : rest.toLowerCase());
}

export function formatAssetName(value, format) {
  const words = wordsOf(value);
  if (!words.length) return '';
  if (format === 'snake') return words.map((word) => word.toLowerCase()).join('_');
  if (format === 'pascal') return words.map(capitalize).join('');
  if (format === 'title') return words.map(capitalize).join('_');
  return stripExtension(value).trim();
}

export function stripAffixes(name, prefix, suffix) {
  let next = String(name || '');
  const pre = normalizeAffix(prefix);
  const suf = normalizeAffix(suffix);
  if (pre && next.toLowerCase().startsWith(pre.toLowerCase())) next = next.slice(pre.length);
  if (suf && next.toLowerCase().endsWith(suf.toLowerCase())) next = next.slice(0, next.length - suf.length);
  return next.replace(/^[_-]+|[_-]+$/g, '');
}

export function applyAffixes(core, prefix, suffix) {
  const pre = normalizeAffix(prefix);
  const suf = normalizeAffix(suffix);
  let next = String(core || '');
  // Callers strip the prefix first, so a lowercase match here is part of the name ("t_rex").
  if (pre && !next.startsWith(pre)) next = `${pre}${next}`;
  if (suf && !next.toLowerCase().endsWith(suf.toLowerCase())) next = `${next}${suf}`;
  return next;
}

export function formatNumber(index, pad) {
  return String(index).padStart(Math.max(1, pad || 2), '0');
}

export function numberingPattern(pad) {
  // At least `pad` digits: 100 or 2049 is a number too, not part of the name.
  return new RegExp(`[_-](\\d{${Math.max(1, pad || 2)},})$`);
}

// A UUID or asset id can end in digits that are not a sequence number.
const MACHINE_ID_TAIL_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|(tex|mesh|mat|pf|aud|vid|fx|stg|mrg|op)_[0-9a-f]{12})$/i;

export function stripTrailingNumber(name, pad) {
  const text = String(name || '');
  return MACHINE_ID_TAIL_RE.test(text) ? text : text.replace(numberingPattern(pad), '');
}

export function parseTrailingNumber(name, pad) {
  const text = String(name || '');
  const match = MACHINE_ID_TAIL_RE.test(text) ? null : text.match(numberingPattern(pad));
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function descriptiveTags(tags) {
  return (Array.isArray(tags) ? tags : [])
    .map((tag) => String(tag || '').trim())
    .filter((tag) => tag && !GENERIC_TAGS.has(tag.toLowerCase()) && !isGenericAssetLabel(tag));
}

function uniqueDescriptiveTags(tags) {
  const seen = new Set();
  const unique = [];
  for (const tag of descriptiveTags(tags)) {
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(tag);
  }
  return unique;
}

/** A label can become a name only when it is already short and name-like. */
function nameLikeLabel(value) {
  const text = String(value || '').trim();
  if (!text || isGenericAssetLabel(text)) return '';
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length > 6) return '';
  if (/[.!?]/.test(text) && words.length > 3) return '';
  return text;
}

function metadataLabel(meta) {
  if (!meta || typeof meta !== 'object') return '';
  for (const key of ['subject', 'title', 'displayName', 'category', 'description', 'notes', 'mood']) {
    const text = nameLikeLabel(meta[key]);
    if (text) return text;
  }
  return '';
}

/** Kept for callers that still inspect prompt text. Rules no longer name from a prompt excerpt. */
export function promptExcerpt(prompt) {
  const words = String(prompt || '')
    .replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ')
    .split(/\s+/)
    .filter((word) => word && !GENERIC_WORDS.has(word.toLowerCase()) && word.length > 1);
  return words.join(' ');
}

/**
 * Choose a descriptive core name from existing asset fields.
 * `bareName` is the current name without the rule's affixes: adding a prefix must not
 * turn a generic name into a descriptive one.
 * @returns {{ core: string, source: string, needsReview: boolean, reason: string }}
 */
export function describeAssetName(row, bareName = row?.name) {
  const current = String(row?.name || '').trim();
  if (current && !isGenericAssetLabel(bareName, row.id)) {
    return { core: current, source: 'current name', needsReview: false, reason: 'Kept the current display name.' };
  }
  const original = stripExtension(row?.originalName || '');
  if (original && !isGenericAssetLabel(original, row.id)) {
    return { core: original, source: 'original import name', needsReview: false, reason: 'Used the original import name.' };
  }
  const meta = metadataLabel(row?.asset?.meta || row?.meta);
  if (meta) {
    return { core: meta, source: 'metadata', needsReview: false, reason: 'Used existing descriptive metadata.' };
  }
  const tags = uniqueDescriptiveTags(row?.tags);
  if (tags.length === 1) {
    return { core: tags[0], source: 'tag', needsReview: false, reason: `Used the existing tag "${tags[0]}".` };
  }
  if (tags.length > 1) {
    return {
      core: current || original || '',
      source: 'none',
      needsReview: true,
      reason: 'Descriptive tags are ambiguous or conflicting, so a name was not chosen from them.',
    };
  }
  if (String(row?.prompt || '').trim()) {
    return {
      core: current || original || '',
      source: 'none',
      needsReview: true,
      reason: 'A generation prompt is present, but rules do not invent a name from it.',
    };
  }
  return {
    core: current || original || '',
    source: 'none',
    needsReview: true,
    reason: 'Not enough descriptive information to propose a reliable name.',
  };
}

export function firstDescriptiveTag(tags) {
  const unique = uniqueDescriptiveTags(tags);
  return unique.length === 1 ? unique[0] : '';
}

export function descriptiveAssetTags(tags) {
  return uniqueDescriptiveTags(tags);
}

export function metadataFolderSegment(meta) {
  const label = metadataLabel(meta);
  return label ? formatAssetName(label, 'title') : '';
}
