/**
 * Character AI authoring — existing schema fields only.
 */
import { normalizeCharacter, normalizeCharacterRagdoll } from './characterSchema.js';

export const CHARACTER_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only (sparse patch):
{
  "name": string,
  "heightMeters": number|null,
  "ragdoll": { /* subset of ragdoll tuning: gravityScale, densityScale, linearDamping, … */ },
  "play": { /* subset of play/camera fields already used on characters */ }
}
Do not invent mesh assets, skeletons, or executable code. Keep id/meshAssetId unchanged.
`.trim();

export function buildCharacterAiMessages({ prompt, character = null, refine = false } = {}) {
  const system = [
    'You are a BloodBound character settings assistant.',
    CHARACTER_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (character) {
    parts.push(`Current character:\n${JSON.stringify({
      id: character.id,
      name: character.name,
      heightMeters: character.heightMeters,
      ragdoll: character.ragdoll,
      play: character.play,
    })}`);
  }
  if (refine) parts.push('Refine the patch.');
  parts.push(String(prompt || '').trim() || 'Slightly taller character with softer ragdoll.');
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

/**
 * @param {string} rawText
 * @param {object|null} current
 */
export function parseAndValidateCharacterAi(rawText, current = null) {
  const parsed = extractJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Model did not return character patch JSON' };
  }
  if (/\bfunction\b|\bTHREE\b/.test(JSON.stringify(parsed))) {
    return { ok: false, error: 'Rejected unsafe character patch' };
  }
  if (!current?.id || !current?.meshAssetId) {
    return { ok: false, error: 'No character selected' };
  }
  const next = {
    ...current,
    name: typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim()
      : current.name,
    heightMeters: parsed.heightMeters !== undefined
      ? parsed.heightMeters
      : current.heightMeters,
    ragdoll: parsed.ragdoll
      ? normalizeCharacterRagdoll({ ...current.ragdoll, ...parsed.ragdoll })
      : current.ragdoll,
    play: parsed.play && typeof parsed.play === 'object'
      ? { ...current.play, ...parsed.play }
      : current.play,
  };
  const normalized = normalizeCharacter(next);
  if (!normalized) return { ok: false, error: 'Character patch failed normalize' };
  return {
    ok: true,
    value: {
      name: normalized.name,
      heightMeters: normalized.heightMeters,
      ragdoll: normalized.ragdoll,
      play: normalized.play,
      _rawPatch: parsed,
    },
  };
}
