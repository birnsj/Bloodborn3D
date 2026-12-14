/**
 * Animation clip AI — metadata suggestions (name / source prompt). No new timeline.
 */

export const ANIMATION_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only:
{
  "name": string,           // clip display name
  "sourcePrompt": string,   // optional motion description
  "loop": boolean,          // playback preference hint
  "speed": number           // 0.25..4 playback rate hint
}
Do not invent track data, bones, or executable code. Do not return keyframes.
`.trim();

export function buildAnimationAiMessages({ prompt, clip = null, refine = false } = {}) {
  const system = [
    'You are a BloodBound Animation workspace assistant.',
    ANIMATION_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (clip) {
    parts.push(`Current clip: id=${clip.id} name=${clip.name || ''} duration=${clip.duration ?? ''}`);
  }
  if (refine) parts.push('Refine the metadata suggestion.');
  parts.push(String(prompt || '').trim() || 'Suggest a clearer clip name.');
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

export function parseAndValidateAnimationAi(rawText) {
  const parsed = extractJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Model did not return animation metadata JSON' };
  }
  if (Array.isArray(parsed.tracks) || parsed.tracks) {
    return { ok: false, error: 'Tracks are not allowed from AI authoring' };
  }
  const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  if (!name) return { ok: false, error: 'Missing name' };
  const speed = Number(parsed.speed);
  return {
    ok: true,
    value: {
      name: name.slice(0, 120),
      sourcePrompt: typeof parsed.sourcePrompt === 'string'
        ? parsed.sourcePrompt.trim().slice(0, 500)
        : '',
      loop: typeof parsed.loop === 'boolean' ? parsed.loop : null,
      speed: Number.isFinite(speed) ? Math.min(4, Math.max(0.25, speed)) : null,
    },
  };
}
