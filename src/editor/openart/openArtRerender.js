/**
 * OpenArt "AI re-render at a higher resolution": the paid half of Upscale.
 * Pure: works out the prompt and form values for an Image to image run that uses the current
 * result as its reference. It never submits anything; the user still presses Estimate and
 * Generate… (the existing spend gate).
 */

export const RERENDER_TARGETS = Object.freeze(['2K', '4K', '8K']);

export const RERENDER_PROMPT = 'Upscale the reference image to a higher resolution. Reproduce it exactly: '
  + 'the same composition, framing, subject, colours, lighting and materials. Only add fine detail and '
  + 'sharpness. Do not add, remove, move or restyle anything.';

const sizeRank = (value) => {
  const m = /^(\d+)\s*k$/i.exec(String(value).trim());
  return m ? Number(m[1]) : null;
};

/**
 * The model's resolution value for `target` ("4K" matches "4K" or "4k"). When the model does not
 * offer it, the largest size it has instead.
 * @returns {{ value: string, exact: boolean } | null} null when the model has no K sizes.
 */
export function pickResolution(options, target) {
  const sized = (Array.isArray(options) ? options : [])
    .map((value) => ({ value, rank: sizeRank(value) }))
    .filter((o) => o.rank != null);
  if (!sized.length) return null;
  const want = sizeRank(target);
  const exact = sized.find((o) => o.rank === want);
  if (exact) return { value: exact.value, exact: true };
  const largest = sized.reduce((a, b) => (b.rank > a.rank ? b : a));
  return { value: largest.value, exact: false };
}

/** The listed aspect ratio ("16:9") closest to width / height, or null. "auto" and others are skipped. */
export function closestAspect(options, width, height) {
  if (!(width > 0) || !(height > 0)) return null;
  const want = Math.log(width / height);
  let best = null;
  for (const value of Array.isArray(options) ? options : []) {
    const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(value));
    if (!m) continue;
    const diff = Math.abs(Math.log(Number(m[1]) / Number(m[2])) - want);
    if (!best || diff < best.diff) best = { value, diff };
  }
  return best ? best.value : null;
}

/** "Match picture" in the Aspect choice: use the listed ratio closest to the picture. */
export const MATCH_PICTURE = 'match';

const RATIO_RE = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/;

/** The model's aspect field and its "w:h" choices ("auto" and other words are left out). */
export function aspectOptionsFromProps(props) {
  const p = props || {};
  const key = p.aspectRatio ? 'aspectRatio' : (p.aspect_ratio ? 'aspect_ratio' : null);
  if (!key) return { key: null, options: [] };
  const options = (Array.isArray(p[key].enum) ? p[key].enum : []).filter((v) => RATIO_RE.test(String(v)));
  return { key, options };
}

const ratioOf = (value) => {
  const m = RATIO_RE.exec(String(value));
  return m ? Number(m[1]) / Number(m[2]) : null;
};

/**
 * Form values for the re-render, from the flattened form properties of the selected model.
 * `aspect` is a chosen "w:h", or MATCH_PICTURE for the listed ratio closest to the picture.
 * Also returns `notes`: plain sentences for anything the user should check before Estimate.
 */
export function rerenderFormValues(props, {
  target = '4K', width = 0, height = 0, aspect: wanted = MATCH_PICTURE,
} = {}) {
  const values = {};
  const notes = [];
  const p = props || {};

  const res = pickResolution(p.resolution?.enum, target);
  if (res) {
    values.resolution = res.value;
    if (!res.exact) notes.push(`This model has no ${target}; set to ${res.value}, its largest size.`);
  } else {
    notes.push('This model has no K size setting; check the size in Generation Settings.');
  }

  const { key: aspectKey, options: aspects } = aspectOptionsFromProps(p);
  const chosen = wanted && wanted !== MATCH_PICTURE ? String(wanted) : null;
  const pictureRatio = width > 0 && height > 0 ? width / height : null;
  const reshapes = (value) => pictureRatio != null && Math.abs(ratioOf(value) / pictureRatio - 1) > 0.02;
  if (!aspectKey || !aspects.length) {
    if (chosen) notes.push(`This model has no aspect ratio setting, so ${chosen} could not be set.`);
  } else if (chosen && aspects.includes(chosen)) {
    values[aspectKey] = chosen;
    if (reshapes(chosen)) notes.push(`Aspect set to ${chosen}, which is a different shape from the picture, so the model will reframe it.`);
  } else {
    const aspect = closestAspect(aspects, width, height);
    if (aspect) {
      values[aspectKey] = aspect;
      if (chosen) notes.push(`This model has no ${chosen}; set to ${aspect}, the closest to the picture.`);
      else if (reshapes(aspect)) notes.push(`This model has no shape matching the picture; set to ${aspect}, the closest, so the edges will change a little.`);
    }
  }

  // One picture per run, so a re-render never multiplies the cost.
  if (p.imageCount) values.imageCount = 1;
  // Prompt rewriting works against "reproduce exactly".
  if (p.autoEnhancePrompt) values.autoEnhancePrompt = false;

  return { values, notes };
}
