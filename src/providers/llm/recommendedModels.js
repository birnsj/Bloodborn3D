/**
 * Suggested instruct models by hardware tier.
 * Catalog ids are hints only — never commit weight files.
 */

/** @typedef {'small'|'medium'|'large'} LlmModelTier */

/**
 * @param {{ totalMemGb?: number, vramGb?: number|null }} hw
 * @returns {LlmModelTier}
 */
export function recommendModelTier(hw = {}) {
  const vram = hw.vramGb != null && Number.isFinite(Number(hw.vramGb))
    ? Number(hw.vramGb)
    : null;
  const ram = Number(hw.totalMemGb) || 0;
  const budget = vram != null && vram > 0 ? vram : ram * 0.35;
  if (budget >= 16) return 'large';
  if (budget >= 10) return 'medium';
  return 'small';
}

/** Ollama pull tags (instruct / JSON-friendly). */
export const OLLAMA_RECOMMENDED = Object.freeze({
  small: Object.freeze([
    { id: 'llama3.2:3b', label: 'Llama 3.2 3B', approxParams: '3B' },
    { id: 'qwen2.5:3b', label: 'Qwen 2.5 3B', approxParams: '3B' },
    { id: 'phi3:mini', label: 'Phi-3 Mini', approxParams: '3.8B' },
  ]),
  medium: Object.freeze([
    { id: 'llama3.1:8b', label: 'Llama 3.1 8B', approxParams: '8B' },
    { id: 'qwen2.5:7b', label: 'Qwen 2.5 7B', approxParams: '7B' },
    { id: 'mistral:7b', label: 'Mistral 7B', approxParams: '7B' },
  ]),
  large: Object.freeze([
    { id: 'llama3.1:8b', label: 'Llama 3.1 8B', approxParams: '8B' },
    { id: 'qwen2.5:14b', label: 'Qwen 2.5 14B', approxParams: '14B' },
    { id: 'mistral-nemo', label: 'Mistral Nemo', approxParams: '12B' },
  ]),
});

/**
 * @param {string} [_providerId]
 * @param {LlmModelTier} tier
 */
export function recommendedModelsFor(_providerId, tier = 'small') {
  const t = tier === 'large' || tier === 'medium' ? tier : 'small';
  return OLLAMA_RECOMMENDED[t];
}

/** Every suggested Ollama tag, small models first. */
export function suggestedModelsFor() {
  const table = OLLAMA_RECOMMENDED;
  const seen = new Set();
  const out = [];
  for (const tier of ['small', 'medium', 'large']) {
    for (const row of table[tier]) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      out.push(row);
    }
  }
  return out;
}
