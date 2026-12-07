/**
 * Which OpenArt schema properties are primary / compact / advanced, and field label text.
 * Plain functions, kept out of schemaForm.jsx so that file only exports components.
 */

/** Always shown when present (besides dedicated prompt / reference UI). */
const PRIMARY_KEYS = new Set([
  'negativePrompt',
  'negative_prompt',
  'aspectRatio',
  'aspect_ratio',
  'resolution',
  'width',
  'height',
  'imageCount',
  'image_count',
  'size',
]);

/**
 * Compact single-row primaries when the schema exposes them.
 * Name-based only — never model-specific hardcoding.
 * Image count stays on its own full-width row (slider needs room).
 */
const COUNT_ROW_KEYS = new Set([
  'imageCount',
  'image_count',
]);

const COMPACT_ROW_KEYS = new Set([
  'aspectRatio',
  'aspect_ratio',
  'resolution',
]);

/** Handled by dedicated OpenArt controls (not SchemaField). */
const SKIP_KEYS = new Set(['prompt', 'image', 'images', 'reference', 'referenceImage']);

export function partitionSchemaKeys(properties = {}) {
  const primary = [];
  const advanced = [];
  for (const key of Object.keys(properties)) {
    if (SKIP_KEYS.has(key)) continue;
    if (PRIMARY_KEYS.has(key)) primary.push(key);
    else advanced.push(key);
  }
  return { primary, advanced };
}

/** Split primary keys: count row, compact ratio/resolution row, then stacked fields. */
export function partitionPrimaryForLayout(properties = {}) {
  const { primary, advanced } = partitionSchemaKeys(properties);
  const count = [];
  const compact = [];
  const rest = [];
  for (const key of primary) {
    if (COUNT_ROW_KEYS.has(key)) count.push(key);
    else if (COMPACT_ROW_KEYS.has(key)) compact.push(key);
    else rest.push(key);
  }
  return { count, compact, rest, advanced };
}

export function humanizeFieldName(name) {
  return String(name || '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}
