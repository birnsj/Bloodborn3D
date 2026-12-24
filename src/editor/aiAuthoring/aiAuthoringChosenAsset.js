import { normalizeMaterialDefinition } from '../../materials/MaterialDefinition.js';
import { fitEffectFlipbooks } from '../../particles/particleSpriteSheet.js';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';

/** True when the prompt asks to apply the asset chosen in the AI Authoring dropdown. */
export function promptUsesChosenAsset(prompt) {
  const text = String(prompt || '').trim().toLowerCase();
  if (!text) return false;
  return /\buse this\b/.test(text)
    || /\bchange (the )?(texture|material)\b/.test(text)
    || /\b(assign|apply|put) (this|the chosen)\b/.test(text);
}

export function chosenAssetPromptLine(asset, role) {
  if (!asset?.id) return '';
  const name = asset.name || asset.id;
  return `Chosen ${role}: id=${asset.id} name=${name}. If the request says use this, change texture, or assign it, use this id.`;
}

export function pinLevelAiChosenMaterial(result, { prompt, materialId, actorIds } = {}) {
  if (!materialId || !promptUsesChosenAsset(prompt)) return result;
  const ids = (actorIds || []).map((id) => String(id || '').trim()).filter(Boolean);
  if (!ids.length) return result;
  const ops = result?.ok && Array.isArray(result.value?.ops) ? [...result.value.ops] : [];
  const kept = ops.filter((op) => op.op !== 'setBrushMaterial');
  for (const actorId of ids) {
    kept.push({ op: 'setBrushMaterial', actorId, materialId });
  }
  return { ok: true, value: { ops: kept } };
}

export function pinMaterialAiChosenTexture(result, currentMaterial, { prompt, textureId } = {}) {
  if (!textureId || !promptUsesChosenAsset(prompt)) return result;
  const base = result?.ok ? result.value : currentMaterial;
  if (!base) return result;
  return {
    ok: true,
    value: normalizeMaterialDefinition({
      ...base,
      id: currentMaterial?.id || base.id,
      baseColorMapId: textureId,
    }),
  };
}

export function pinParticleAiChosenTexture(result, currentEffect, { prompt, textureId, spriteSheets } = {}) {
  if (!textureId || !promptUsesChosenAsset(prompt)) return result;
  const base = result?.ok ? result.value : currentEffect;
  if (!base?.emitters?.length) return result;
  const next = normalizeParticleSystemDefinition({
    ...base,
    id: currentEffect?.id || base.id,
    emitters: base.emitters.map((emitter) => ({ ...emitter, textureAssetId: textureId })),
  });
  return {
    ok: true,
    value: spriteSheets ? normalizeParticleSystemDefinition(fitEffectFlipbooks(next, spriteSheets)) : next,
  };
}
