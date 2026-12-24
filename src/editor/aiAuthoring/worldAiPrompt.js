/**
 * World Settings AI: sparse patches only — applied via existing SetWorld* commands.
 */

export const WORLD_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (no markdown) with optional sparse patches:
{
  "play": { /* subset of world.play fields: cameraMode, moveSpeed, … */ },
  "ambient": { "color": "#rrggbb", "intensity": number },
  "scene": {
    "background": { "type": "color"|"sky"|"environment", "color": "#rrggbb" },
    "fog": { "enabled": boolean, "type": string, "color": "#rrggbb", "near": number, "far": number, "density": number },
    "sky": { /* known sky fields only */ },
    "environmentIntensity": number
  },
  "renderer": {
    "toneMapping": string,
    "exposure": number,
    "shadows": boolean,
    "shadowMapType": string,
    "outputColorSpace": string
  },
  "post": { /* only known post-processing toggles/intensities if present */ }
}
Do not invent actors, materials, or executable code. Omit unknown keys.
`.trim();

/**
 * @param {{ prompt: string, worldSummary?: object, refine?: boolean }} opts
 */
export function buildWorldAiMessages({ prompt, worldSummary = null, refine = false } = {}) {
  const system = [
    'You are a BloodBound World Settings assistant.',
    WORLD_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (worldSummary) {
    parts.push('Edit these world settings. Return a sparse patch with only the fields the request asks to change:');
    parts.push(JSON.stringify(worldSummary));
  }
  if (refine) parts.push('Refine: change only what the prompt asks.');
  parts.push(String(prompt || '').trim() || 'Slightly warmer ambient light.');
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

const PLAY_KEYS = new Set([
  'cameraMode', 'moveSpeed', 'sprintMultiplier', 'lookSensitivity',
  'jumpForce', 'gravity', 'eyeHeight', 'capsuleHeight', 'capsuleRadius',
  'thirdPersonDistance', 'thirdPersonHeight', 'thirdPersonLag',
]);

const AMBIENT_KEYS = new Set(['color', 'intensity']);

/**
 * @param {string} rawText
 */
export function parseAndValidateWorldAi(rawText) {
  const parsed = extractJson(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Model did not return a world patch JSON object' };
  }
  const blob = JSON.stringify(parsed);
  if (/\bfunction\b|\bTHREE\b|\bimport\s+/.test(blob)) {
    return { ok: false, error: 'Rejected unsafe world patch' };
  }
  /** @type {Record<string, object>} */
  const value = {};
  if (parsed.play && typeof parsed.play === 'object') {
    const play = {};
    for (const [k, v] of Object.entries(parsed.play)) {
      if (PLAY_KEYS.has(k)) play[k] = v;
    }
    if (Object.keys(play).length) value.play = play;
  }
  if (parsed.ambient && typeof parsed.ambient === 'object') {
    const ambient = {};
    for (const [k, v] of Object.entries(parsed.ambient)) {
      if (AMBIENT_KEYS.has(k)) ambient[k] = v;
    }
    if (Object.keys(ambient).length) value.ambient = ambient;
  }
  if (parsed.scene && typeof parsed.scene === 'object') {
    // Pass through scene object; World commands normalize.
    value.scene = parsed.scene;
  }
  if (parsed.renderer && typeof parsed.renderer === 'object') {
    value.renderer = parsed.renderer;
  }
  if (parsed.post && typeof parsed.post === 'object') {
    value.post = parsed.post;
  }
  if (!Object.keys(value).length) {
    return { ok: false, error: 'World patch was empty after validation' };
  }
  return { ok: true, value };
}
