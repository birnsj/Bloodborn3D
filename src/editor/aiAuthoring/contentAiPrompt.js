/**
 * Content Browser identity suggestions — rename only (tags read-only unless a write path exists).
 */

export const CONTENT_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only:
{
  "displayName": string,   // suggested display name for the asset
  "description": string    // optional short description (ignored if no write path)
}
Do not invent tags, folders, or file moves unless asked; prefer a clear displayName.
No executable code.
`.trim();

export function buildContentAiMessages({ prompt, asset = null, refine = false } = {}) {
  const system = [
    'You are a BloodBound Content Browser naming assistant.',
    CONTENT_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (asset) {
    parts.push(`Current asset: id=${asset.id} name=${asset.name || asset.displayName || ''} type=${asset.type || ''}`);
  }
  if (refine) parts.push('Refine the naming suggestion.');
  parts.push(String(prompt || '').trim() || 'Suggest a clearer display name.');
  parts.push('Respond with JSON only.');
  return [
    { role: 'system', content: system },
    { role: 'user', content: parts.join('\n\n') },
  ];
}

function extractJson(text) {
  const raw = String(text || '').trim();
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1].trim() : raw;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function parseAndValidateContentAi(rawText) {
  const parsed = extractJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Model did not return naming JSON' };
  }
  const displayName = typeof parsed.displayName === 'string'
    ? parsed.displayName.trim()
    : (typeof parsed.name === 'string' ? parsed.name.trim() : '');
  if (!displayName) {
    return { ok: false, error: 'Missing displayName' };
  }
  if (displayName.length > 120) {
    return { ok: false, error: 'displayName too long' };
  }
  return {
    ok: true,
    value: {
      displayName,
      description: typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 500) : '',
    },
  };
}
