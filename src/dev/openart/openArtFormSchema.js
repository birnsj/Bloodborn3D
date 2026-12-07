/**
 * OpenArt `model form` schema helpers. Pure (no Node built-ins) so the editor can import them too.
 *
 * The schema from the CLI is the source of truth for what each model accepts. Some models
 * (Kling v3, Kling 4 Omni) put their fields inside `oneOf` variants that share the same
 * aspectRatio / resolution / duration, so those are flattened here. The first variant that
 * declares a key wins, because it carries the default.
 */

export function flattenFormProperties(jsonSchema) {
  const out = {};
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.properties && typeof node.properties === 'object') {
      for (const [key, value] of Object.entries(node.properties)) {
        if (!Object.prototype.hasOwnProperty.call(out, key)) out[key] = value;
      }
    }
    for (const branch of [...(node.oneOf || []), ...(node.anyOf || [])]) visit(branch);
  };
  visit(jsonSchema);
  return out;
}

/** Values the schema lists for a key, or null when it does not list any. */
export function schemaEnum(properties, key) {
  const allowed = properties?.[key]?.enum;
  return Array.isArray(allowed) ? allowed : null;
}

/**
 * Decide which video choices to send to the CLI, given the model's flattened properties.
 * - A field the model does not declare is not sent (null), e.g. gemini has no resolution.
 * - A value the schema lists is sent as-is; a value it does not list throws a coded error,
 *   before any dry-run or paid call.
 * - A missing choice (null / '') is not sent.
 */
export function sendableVideoChoices(properties, choices) {
  const out = {};
  for (const [key, value] of Object.entries(choices)) {
    if (value == null || value === '' || !Object.prototype.hasOwnProperty.call(properties, key)) {
      out[key] = null;
      continue;
    }
    const allowed = schemaEnum(properties, key);
    if (allowed && !allowed.includes(value)) {
      const code = key === 'aspectRatio' ? 'INVALID_ASPECT' : key === 'resolution' ? 'INVALID_RESOLUTION' : 'INVALID_CHOICE';
      throw Object.assign(
        new Error(`This model does not offer ${key} “${value}”. Offered: ${allowed.join(', ')}`),
        { code },
      );
    }
    out[key] = value;
  }
  return out;
}
