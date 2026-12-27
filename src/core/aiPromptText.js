/**
 * Text helpers shared by the AI prompt builders: reading a JSON reply and naming the chosen asset.
 */

function parseObject(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function parseBraced(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? parseObject(text.slice(start, end + 1)) : null;
}

/**
 * The JSON object in a model reply: bare, inside a code fence, or surrounded by prose.
 * Returns null when the reply holds no readable object.
 */
export function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const whole = raw.startsWith('{') ? parseObject(raw) : null;
  if (whole) return whole;
  for (const [, body] of raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) {
    const fenced = parseBraced(body);
    if (fenced) return fenced;
  }
  return parseBraced(raw);
}

/** The system-prompt line naming the asset picked in the authoring panel; '' when none is. */
export function chosenAssetPromptLine(asset, role, instruction) {
  if (!asset?.id) return '';
  return `Chosen ${role}: id=${asset.id} name=${asset.name || asset.id}. ${instruction}`;
}
