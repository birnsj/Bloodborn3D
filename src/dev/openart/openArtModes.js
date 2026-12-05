/**
 * OpenArt mode catalog helpers (engine-neutral / browser-safe).
 * Keep free of Node builtins so the editor UI can import this module.
 */

/** All modes BloodBound surfaces in AI Assets (image + video + shot-plan). */
export const OPENART_ALL_MODES = Object.freeze([
  'text2image',
  'image2image',
  'text2video',
  'image2video',
  'element2video',
  'preview-shot-plan',
  'generate-shot-video',
]);

/** Modes `openart generate image|video` can actually submit (CLI 0.1.1). */
export const OPENART_CLI_SUBMITTABLE_MODES = Object.freeze([
  'text2image',
  'image2image',
  'text2video',
  'image2video',
]);

export const OPENART_VIDEO_MODES = Object.freeze([
  'text2video',
  'image2video',
  'element2video',
  'generate-shot-video',
]);

export const OPENART_MODE_LABELS = Object.freeze({
  'text2image': 'Text to image',
  'image2image': 'Image to image',
  'text2video': 'Text to video',
  'image2video': 'Image to video',
  'element2video': 'Element to video',
  'preview-shot-plan': 'Preview shot plan',
  'generate-shot-video': 'Generate shot video',
});

export function isOpenArtVideoMode(mode) {
  return OPENART_VIDEO_MODES.includes(mode);
}

export function isOpenArtCliSubmittableMode(mode) {
  return OPENART_CLI_SUBMITTABLE_MODES.includes(mode);
}

export function openArtModeLabel(mode) {
  return OPENART_MODE_LABELS[mode] || mode;
}

export function openArtNeedsReference(mode) {
  return mode === 'image2image' || mode === 'image2video';
}

/** Flatten image + video mode entries from a model list item. */
export function listModesForModel(model) {
  const out = [];
  const seen = new Set();
  for (const bucket of ['image', 'video']) {
    const arr = model?.modes?.[bucket];
    if (!Array.isArray(arr)) continue;
    for (const entry of arr) {
      const mode = typeof entry === 'string' ? entry : entry?.mode;
      if (!mode || seen.has(mode)) continue;
      seen.add(mode);
      out.push(typeof entry === 'string' ? { mode, description: '' } : entry);
    }
  }
  return out;
}

export function modelSupportsMode(model, mode) {
  return listModesForModel(model).some((m) => m.mode === mode);
}

export function modelsSupportingMode(models, mode) {
  return (models || []).filter((m) => modelSupportsMode(m, mode));
}

/** Modes available from the live model catalog (ordered). */
export function listOpenArtCatalogModes(models = []) {
  const present = new Set();
  for (const model of models || []) {
    for (const entry of listModesForModel(model)) {
      if (OPENART_ALL_MODES.includes(entry.mode)) present.add(entry.mode);
    }
  }
  return OPENART_ALL_MODES
    .filter((mode) => present.has(mode))
    .map((mode) => {
      let description = '';
      for (const model of models || []) {
        const hit = listModesForModel(model).find((m) => m.mode === mode);
        if (hit?.description) {
          description = hit.description;
          break;
        }
      }
      return {
        mode,
        label: OPENART_MODE_LABELS[mode] || mode,
        description,
        cliSubmittable: isOpenArtCliSubmittableMode(mode),
        media: isOpenArtVideoMode(mode) ? 'video' : 'image',
      };
    });
}
