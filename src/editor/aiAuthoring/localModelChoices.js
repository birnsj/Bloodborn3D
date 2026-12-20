/**
 * Model dropdown rows for local AI Authoring.
 * Installed models win. When the probe list is empty, show the suggested tags
 * so the Model field stays a dropdown instead of a typed tag list.
 */

const CLOUD_MODEL_ID = /^(gpt-|o1|o3|chatgpt|text-davinci|davinci|curie|babbage|ada)/i;

function pushChoice(out, seen, row) {
  const id = String(row?.id || '').trim();
  if (!id || seen.has(id)) return;
  seen.add(id);
  const label = String(row?.label || '').trim();
  out.push({
    id,
    label: label && label !== id ? `${label} (${id})` : id,
  });
}

/**
 * @param {{ id?: string, label?: string }[]} installed
 * @param {{ id?: string, label?: string }[]} recommended
 * @param {string} current
 * @returns {{ id: string, label: string }[]}
 */
export function localModelChoices(installed = [], recommended = [], current = '') {
  const out = [];
  const seen = new Set();
  const source = installed.length > 0 ? installed : recommended;
  for (const row of source) pushChoice(out, seen, row);

  const currentId = String(current || '').trim();
  if (currentId && !seen.has(currentId) && !CLOUD_MODEL_ID.test(currentId)) {
    out.unshift({ id: currentId, label: currentId });
  }
  return out;
}
