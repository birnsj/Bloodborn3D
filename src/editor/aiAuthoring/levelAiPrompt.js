/**
 * Level Details AI — validated command-plan JSON only (no freeform code).
 */

export const LEVEL_AI_ALLOWED_OPS = Object.freeze([
  'rename',
  'setTransform',
  'setFlags',
  'setBrushMaterial',
  'setStaticMeshAsset',
  'setParticleAsset',
  'setComponentNumber',
]);

export const LEVEL_AI_SCHEMA_SUMMARY = `
Return ONE JSON object only:
{
  "ops": [
    { "op": "rename", "actorId": string, "name": string },
    { "op": "setTransform", "actorId": string,
      "position": {"x","y","z"}?, "rotation": {"x","y","z"}?, "scale": {"x","y","z"}? },
    { "op": "setFlags", "actorId": string, "visible": boolean?, "locked": boolean? },
    { "op": "setBrushMaterial", "actorId": string, "materialId": string|null },
    { "op": "setStaticMeshAsset", "actorId": string, "meshAssetId": string },
    { "op": "setParticleAsset", "actorId": string, "particleAssetId": string },
    { "op": "setComponentNumber", "actorId": string, "component": string, "property": string, "value": number }
  ]
}
Only use ops from that list. Prefer selected actor ids from context. No create-component, no filesystem, no code.
`.trim();

/**
 * @param {{
 *   prompt: string,
 *   selectionSummary?: object,
 *   refine?: boolean,
 * }} opts
 */
export function buildLevelAiMessages({
  prompt,
  selectionSummary = null,
  refine = false,
  chosenAsset = null,
} = {}) {
  const system = [
    'You are a BloodBound level editor assistant. Emit a validated command plan only.',
    LEVEL_AI_SCHEMA_SUMMARY,
  ].join('\n\n');
  const parts = [];
  if (selectionSummary) {
    parts.push(`Editor selection context:\n${JSON.stringify(selectionSummary)}`);
  }
  if (chosenAsset?.id) {
    parts.push(`Chosen material: id=${chosenAsset.id} name=${chosenAsset.name || chosenAsset.id}. If the request says use this, change texture, or assign it, setBrushMaterial to this id.`);
  }
  if (refine) parts.push('Refine the previous plan intent.');
  parts.push(String(prompt || '').trim() || 'Rename the selection to Marker.');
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
 * @param {{ allowedActorIds?: Set<string>|string[] }} [opts]
 */
export function parseAndValidateLevelAi(rawText, opts = {}) {
  const parsed = extractJson(rawText);
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Model did not return a command plan' };
  }
  if (/\bfunction\b|\bTHREE\b|\bimport\s+|\beval\b/.test(JSON.stringify(parsed))) {
    return { ok: false, error: 'Rejected unsafe command plan' };
  }
  const rawOps = Array.isArray(parsed.ops) ? parsed.ops : [];
  if (!rawOps.length) return { ok: false, error: 'Command plan had no ops' };

  const allowedIds = opts.allowedActorIds
    ? new Set(
      Array.isArray(opts.allowedActorIds)
        ? opts.allowedActorIds
        : [...opts.allowedActorIds],
    )
    : null;

  const ops = [];
  for (const row of rawOps.slice(0, 32)) {
    if (!row || typeof row !== 'object') continue;
    const op = String(row.op || '').trim();
    if (!LEVEL_AI_ALLOWED_OPS.includes(op)) continue;
    const actorId = String(row.actorId || '').trim();
    if (!actorId) continue;
    if (allowedIds && !allowedIds.has(actorId)) continue;

    if (op === 'rename') {
      const name = String(row.name || '').trim().slice(0, 120);
      if (!name) continue;
      ops.push({ op, actorId, name });
      continue;
    }
    if (op === 'setTransform') {
      const next = { op, actorId };
      for (const key of ['position', 'rotation', 'scale']) {
        if (row[key] && typeof row[key] === 'object') {
          next[key] = {
            x: Number(row[key].x),
            y: Number(row[key].y),
            z: Number(row[key].z),
          };
          if (![next[key].x, next[key].y, next[key].z].every(Number.isFinite)) {
            delete next[key];
          }
        }
      }
      if (next.position || next.rotation || next.scale) ops.push(next);
      continue;
    }
    if (op === 'setFlags') {
      const next = { op, actorId };
      if (typeof row.visible === 'boolean') next.visible = row.visible;
      if (typeof row.locked === 'boolean') next.locked = row.locked;
      if (next.visible !== undefined || next.locked !== undefined) ops.push(next);
      continue;
    }
    if (op === 'setBrushMaterial') {
      const materialId = row.materialId == null || row.materialId === ''
        ? null
        : String(row.materialId).trim();
      ops.push({ op, actorId, materialId });
      continue;
    }
    if (op === 'setStaticMeshAsset') {
      const meshAssetId = String(row.meshAssetId || '').trim();
      if (!meshAssetId) continue;
      ops.push({ op, actorId, meshAssetId });
      continue;
    }
    if (op === 'setParticleAsset') {
      const particleAssetId = String(row.particleAssetId || '').trim();
      if (!particleAssetId) continue;
      ops.push({ op, actorId, particleAssetId });
      continue;
    }
    if (op === 'setComponentNumber') {
      const component = String(row.component || '').trim();
      const property = String(row.property || '').trim();
      const value = Number(row.value);
      if (!component || !property || !Number.isFinite(value)) continue;
      // Allowlist common numeric props only.
      const allowedProps = new Set([
        'intensity', 'range', 'angle', 'emissionRate', 'maxParticles',
        'radius', 'height', 'width', 'depth',
      ]);
      if (!allowedProps.has(property)) continue;
      ops.push({ op, actorId, component, property, value });
    }
  }

  if (!ops.length) return { ok: false, error: 'No allowed ops after validation' };
  return { ok: true, value: { ops } };
}
