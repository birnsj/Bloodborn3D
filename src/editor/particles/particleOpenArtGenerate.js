/**
 * Visual FX OpenArt spend path.
 * Estimate every planned job, then after confirmSpend generate / wait / download /
 * import as a texture only. Imported sheets have the plate knocked out to
 * transparency. Flipbook imports write spriteSheet meta.
 * No automatic retries. Tests inject a mock client so they never spend.
 */
import {
  approveOpenArtGeneration,
  downloadOpenArtJob,
  estimateOpenArtGeneration,
  fetchOpenArtModelForm,
  fetchOpenArtModels,
  fetchOpenArtStatus,
  importOpenArtStaging,
  waitOpenArtJob,
} from '../../io/openArtClient.js';
import { patchTextureAssetMeta, replaceTextureFile } from '../../io/assetFileApi.js';
import { makeParticleSheetTransparentPng } from './particleSheetTransparencyApply.js';
import { modelsSupportingMode } from '../../providers/openart/openArtModes.js';
import {
  flattenFormProperties,
  schemaEnum,
} from '../../providers/openart/openArtFormSchema.js';
import {
  OPENART_EMITTER_STILLS,
  OPENART_FLIPBOOK_SHEET,
  OPENART_PARTICLE_DEFAULTS,
  OPENART_PARTICLE_MODE,
  isUsableOpenArtFlipbookSheet,
  normalizeOpenArtFlipbookSheet,
  playbackOpenArtSheetForImage,
  planParticleOpenArtJobs,
  planParticleOpenArtRefine,
  readImageDimensions,
} from '../../particles/particleOpenArtJobs.js';
import { uploadOpenArtReference } from '../../io/openArtClient.js';
import { resolveGenerationPixelSize } from '../aiAssets/generationFrame.js';

export const defaultParticleOpenArtClient = {
  fetchStatus: fetchOpenArtStatus,
  fetchModels: fetchOpenArtModels,
  fetchForm: fetchOpenArtModelForm,
  estimate: estimateOpenArtGeneration,
  generate: approveOpenArtGeneration,
  wait: waitOpenArtJob,
  download: downloadOpenArtJob,
  importStaging: importOpenArtStaging,
  patchMeta: patchTextureAssetMeta,
  replaceTexture: replaceTextureFile,
  makeSheetTransparent: makeParticleSheetTransparentPng,
  readTextureBytes: async (previewUrl) => {
    const res = await fetch(previewUrl);
    if (!res.ok) throw new Error(`Could not read imported texture (${res.status})`);
    return new Uint8Array(await res.arrayBuffer());
  },
  uploadReference: uploadOpenArtReference,
};

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function offeredValues(form, key, fallback) {
  const props = flattenFormProperties(form?.jsonSchema);
  const listed = schemaEnum(props, key);
  if (listed?.length) return listed.map(String);
  return fallback;
}

/** GPT Image models list size as resolutionTier (`1k` / `2k` / `4k`) instead of resolution. */
function offeredSize(form, fallback) {
  const props = flattenFormProperties(form?.jsonSchema);
  const resolution = schemaEnum(props, 'resolution');
  if (resolution?.length) return { field: 'resolution', values: resolution.map(String) };
  const tier = schemaEnum(props, 'resolutionTier');
  if (tier?.length) return { field: 'resolutionTier', values: tier.map(String) };
  return { field: 'resolution', values: fallback };
}

function pickListed(value, offered, fallback) {
  const want = String(value || '');
  if (offered.includes(want)) return want;
  const wantLower = want.toLowerCase();
  const same = offered.find((item) => String(item).toLowerCase() === wantLower);
  if (same) return same;
  if (offered.includes(fallback)) return fallback;
  const fallbackLower = String(fallback || '').toLowerCase();
  const fallbackHit = offered.find((item) => String(item).toLowerCase() === fallbackLower);
  if (fallbackHit) return fallbackHit;
  return offered[0] || fallback;
}

/** Load text-to-image models and the selected model's aspect / resolution lists. */
export async function loadParticleOpenArtCatalog({
  client = defaultParticleOpenArtClient,
  modelId = OPENART_PARTICLE_DEFAULTS.modelId,
} = {}) {
  const status = await client.fetchStatus();
  if (!status?.ok) {
    return {
      ok: false,
      error: status?.error || 'OpenArt unavailable',
      models: [],
      modelId,
      aspectRatios: [OPENART_PARTICLE_DEFAULTS.aspectRatio],
      resolutions: [OPENART_PARTICLE_DEFAULTS.resolution],
      resolutionField: 'resolution',
      aspectRatio: OPENART_PARTICLE_DEFAULTS.aspectRatio,
      resolution: OPENART_PARTICLE_DEFAULTS.resolution,
    };
  }
  const modelsRes = await client.fetchModels();
  const models = modelsSupportingMode(modelsRes?.models || [], OPENART_PARTICLE_MODE);
  const chosen = models.find((m) => m.id === modelId)
    || models.find((m) => m.id === OPENART_PARTICLE_DEFAULTS.modelId)
    || models[0]
    || null;
  const nextModelId = chosen?.id || modelId || OPENART_PARTICLE_DEFAULTS.modelId;
  const formRes = nextModelId
    ? await client.fetchForm(nextModelId, OPENART_PARTICLE_MODE)
    : null;
  const form = formRes?.form || formRes;
  const aspectRatios = offeredValues(form, 'aspectRatio', [OPENART_PARTICLE_DEFAULTS.aspectRatio]);
  const size = offeredSize(form, [OPENART_PARTICLE_DEFAULTS.resolution]);
  return {
    ok: true,
    error: null,
    status,
    models,
    modelId: nextModelId,
    aspectRatios,
    resolutions: size.values,
    resolutionField: size.field,
    aspectRatio: pickListed(
      OPENART_PARTICLE_DEFAULTS.aspectRatio,
      aspectRatios,
      OPENART_PARTICLE_DEFAULTS.aspectRatio,
    ),
    resolution: pickListed(
      OPENART_PARTICLE_DEFAULTS.resolution,
      size.values,
      OPENART_PARTICLE_DEFAULTS.resolution,
    ),
  };
}

export async function loadParticleOpenArtModelForm({
  client = defaultParticleOpenArtClient,
  modelId,
  aspectRatio = OPENART_PARTICLE_DEFAULTS.aspectRatio,
  resolution = OPENART_PARTICLE_DEFAULTS.resolution,
} = {}) {
  const formRes = await client.fetchForm(modelId, OPENART_PARTICLE_MODE);
  const form = formRes?.form || formRes;
  const aspectRatios = offeredValues(form, 'aspectRatio', [OPENART_PARTICLE_DEFAULTS.aspectRatio]);
  const size = offeredSize(form, [OPENART_PARTICLE_DEFAULTS.resolution]);
  return {
    form,
    aspectRatios,
    resolutions: size.values,
    resolutionField: size.field,
    aspectRatio: pickListed(aspectRatio, aspectRatios, OPENART_PARTICLE_DEFAULTS.aspectRatio),
    resolution: pickListed(resolution, size.values, OPENART_PARTICLE_DEFAULTS.resolution),
  };
}

function estimatePayload(job) {
  const resolutionField = job.resolutionField || 'resolution';
  return {
    prompt: job.prompt,
    modelId: job.modelId,
    mode: job.mode,
    aspectRatio: job.aspectRatio,
    resolution: job.resolution,
    imagePaths: job.imagePaths || null,
    formValues: {
      aspectRatio: job.aspectRatio,
      [resolutionField]: job.resolution,
    },
  };
}

/**
 * Estimate every planned job. Does not generate.
 * @returns {{ jobs: object[], estimates: object[], totalCredits: number }}
 */
export async function estimateParticleOpenArtJobs({
  hint,
  includeEmitters,
  includeFlipbooks,
  emitterLoop,
  flipbookLoop,
  blackAndWhite,
  modelId,
  aspectRatio,
  resolution,
  resolutionField = 'resolution',
  flipbookColumns,
  flipbookRows,
  flipbookFps,
  chaos,
  size,
  style,
  client = defaultParticleOpenArtClient,
} = {}) {
  const output = resolveGenerationPixelSize({ aspectRatio, resolution });
  const base = resolveGenerationPixelSize({ aspectRatio, resolution: '1K' });
  const planned = planParticleOpenArtJobs({
    hint,
    includeEmitters,
    includeFlipbooks,
    emitterLoop,
    flipbookLoop,
    blackAndWhite,
    modelId,
    aspectRatio,
    resolution,
    flipbookColumns,
    flipbookRows,
    flipbookFps,
    flipbookSheetWidth: output.width,
    flipbookSheetHeight: output.height,
    flipbookBaseWidth: base.width,
    flipbookBaseHeight: base.height,
    chaos,
    size,
    style,
  });
  if (planned.error) throw fail('INVALID_JOBS', planned.error);

  const estimates = [];
  for (const job of planned.jobs) {
    const estimate = await client.estimate(estimatePayload({ ...job, resolutionField }));
    if (!estimate?.estimateId) {
      throw fail('ESTIMATE_FAILED', 'OpenArt estimate did not return an estimate id');
    }
    estimates.push({ ...job, estimate });
  }
  const totalCredits = estimates.reduce((sum, row) => {
    const n = Number(row.estimate?.totalCredits);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
  return { jobs: planned.jobs, estimates, totalCredits };
}

async function uploadRefineReference(previewUrl, client) {
  if (!previewUrl) throw fail('REFINE_SHEET', 'Open an OpenArt particle sheet before refining.');
  const bytes = await client.readTextureBytes(previewUrl);
  if (!bytes?.length) throw fail('REFINE_SHEET', 'Could not read the current OpenArt sheet.');
  if (typeof client.uploadReference !== 'function') {
    throw fail('REFINE_UPLOAD', 'OpenArt reference upload is unavailable.');
  }
  const blob = typeof File === 'function'
    ? new File([bytes], 'particle-refine.png', { type: 'image/png' })
    : new Blob([bytes], { type: 'image/png' });
  if (!blob.name) blob.name = 'particle-refine.png';
  const uploaded = await client.uploadReference(blob);
  if (!uploaded?.absolutePath) {
    throw fail('REFINE_UPLOAD', 'OpenArt reference upload did not return a staging path.');
  }
  return uploaded.absolutePath;
}

/**
 * Estimate an image-to-image refine of the current OpenArt sheet.
 * Uploads the sheet as the reference. Does not generate.
 */
export async function estimateParticleOpenArtRefine({
  refinePrompt,
  kind,
  looping,
  blackAndWhite,
  modelId,
  aspectRatio,
  resolution,
  resolutionField = 'resolution',
  columns,
  rows,
  fps,
  frameCount,
  previewUrl,
  chaos,
  size,
  style,
  client = defaultParticleOpenArtClient,
} = {}) {
  const output = resolveGenerationPixelSize({ aspectRatio, resolution });
  const planned = planParticleOpenArtRefine({
    refinePrompt,
    kind,
    looping,
    blackAndWhite,
    modelId,
    aspectRatio,
    resolution,
    columns,
    rows,
    fps,
    frameCount,
    sheetWidth: output.width,
    sheetHeight: output.height,
    chaos,
    size,
    style,
  });
  if (planned.error) throw fail('INVALID_JOBS', planned.error);
  const imagePath = await uploadRefineReference(previewUrl, client);
  const estimates = [];
  for (const job of planned.jobs) {
    const estimate = await client.estimate(estimatePayload({
      ...job,
      resolutionField,
      imagePaths: [imagePath],
    }));
    if (!estimate?.estimateId) {
      throw fail('ESTIMATE_FAILED', 'OpenArt estimate did not return an estimate id');
    }
    estimates.push({ ...job, imagePaths: [imagePath], estimate });
  }
  const totalCredits = estimates.reduce((sum, row) => {
    const n = Number(row.estimate?.totalCredits);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
  return { jobs: planned.jobs, estimates, totalCredits };
}

function importTags(kind) {
  return kind === 'flipbook'
    ? ['openart', 'particle', 'flipbook', 'generated']
    : ['openart', 'particle', 'generated'];
}

function importName(kind, hint) {
  const subject = String(hint || '').trim().replace(/\s+/g, ' ') || 'particle';
  const short = subject.length > 28 ? `${subject.slice(0, 27)}…` : subject;
  return kind === 'flipbook' ? `OpenArt flipbook ${short}` : `OpenArt emitter stills ${short}`;
}

function textureUrl(imported) {
  return imported?.previewUrl
    || (imported?.texture?.path ? `/assets/${imported.texture.path}` : null);
}

async function readImportedBytes(imported, client) {
  const url = textureUrl(imported);
  if (!url) return null;
  return client.readTextureBytes(url);
}

/** Knock out an opaque plate so imported AI sheets sit on transparency. */
async function sitImportedSheetOnTransparency(imported, client) {
  if (typeof client.makeSheetTransparent !== 'function' || typeof client.replaceTexture !== 'function') {
    return readImportedBytes(imported, client);
  }
  const bytes = await readImportedBytes(imported, client);
  if (!bytes) return null;
  const converted = await client.makeSheetTransparent(bytes);
  if (!converted) return bytes;
  await client.replaceTexture(
    imported.texture.id,
    new Blob([converted], { type: 'image/png' }),
  );
  return converted;
}

async function textureSize(imported, client) {
  const bytes = await readImportedBytes(imported, client);
  return bytes ? readImageDimensions(bytes) : null;
}

/**
 * Paid generate. Requires confirmSpend:true and a prior estimate per job.
 * Imports textures with createMaterial:false. Does not retry a failed job.
 * If a flipbook picture does not divide by the requested grid, keeps the
 * imported texture and stops before assemble.
 */
export async function runParticleOpenArtGenerate({
  estimates,
  confirmSpend = false,
  hint = '',
  client = defaultParticleOpenArtClient,
  onProgress = null,
} = {}) {
  if (!Array.isArray(estimates) || !estimates.length) {
    throw fail('ESTIMATE_REQUIRED', 'Estimate the cost before generating');
  }
  if (confirmSpend !== true) {
    throw fail('APPROVAL_REQUIRED', 'Paid generation requires explicit approval');
  }

  const imported = [];
  for (let i = 0; i < estimates.length; i += 1) {
    const row = estimates[i];
    const estimateId = row.estimate?.estimateId || row.estimateId;
    if (!estimateId) {
      throw fail('ESTIMATE_REQUIRED', 'Estimate the cost before generating');
    }
    onProgress?.(`Generating ${row.kind} (${i + 1}/${estimates.length})…`);
    const gen = await client.generate({ estimateId, confirmSpend: true });
    const waited = await client.wait({
      jobId: gen.jobId,
      generationId: gen.generationId,
      timeout: '5m',
    });
    if (waited?.job?.status === 'failed') {
      throw fail('GENERATION_FAILED', waited.job.error || 'OpenArt generation failed');
    }
    onProgress?.(`Downloading ${row.kind}…`);
    const downloaded = await client.download({ jobId: gen.jobId });
    const stagingId = downloaded?.staging?.stagingId;
    if (!stagingId) throw fail('DOWNLOAD_FAILED', 'OpenArt download did not return a staging id');

    onProgress?.(`Importing ${row.kind} texture…`);
    const result = await client.importStaging({
      stagingId,
      createMaterial: false,
      textureName: importName(row.kind, hint),
      tags: importTags(row.kind),
    });
    if (!result?.texture?.id) {
      throw fail('IMPORT_FAILED', 'OpenArt import did not return a texture');
    }
    if (result.material) {
      throw fail('IMPORT_MATERIAL', 'Particle art must import as a texture only');
    }

    const entry = {
      kind: row.kind,
      textureId: result.texture.id,
      texture: result.texture,
      previewUrl: result.previewUrl || null,
      sheetOk: true,
    };

    if (row.kind === 'flipbook' || row.kind === 'sprite') {
      const fallback = row.kind === 'sprite'
        ? OPENART_EMITTER_STILLS
        : OPENART_FLIPBOOK_SHEET;
      const sheet = normalizeOpenArtFlipbookSheet({
        columns: row.columns ?? fallback.columns,
        rows: row.rows ?? fallback.rows,
        fps: row.kind === 'sprite' ? 0 : (row.fps ?? fallback.fps),
        frameCount: row.frameCount,
      });
      const converted = await sitImportedSheetOnTransparency(result, client);
      const size = converted ? readImageDimensions(converted) : await textureSize(result, client);
      const fitted = size
        ? playbackOpenArtSheetForImage(sheet, size.width, size.height)
        : sheet;
      if (!size || !isUsableOpenArtFlipbookSheet(size.width, size.height, fitted.columns, fitted.rows)) {
        entry.sheetOk = false;
        imported.push(entry);
        const kindLabel = row.kind === 'sprite' ? 'emitter stills sheet' : 'flipbook';
        return {
          ok: false,
          assemble: false,
          imported,
          error: `Imported ${kindLabel} does not divide into a ${fitted.columns}×${fitted.rows} sheet. The texture was kept; the particle was not assembled.`,
        };
      }
      const spriteSheet = {
        columns: fitted.columns,
        rows: fitted.rows,
        frameCount: fitted.frameCount,
        ...(row.kind === 'sprite' ? { fps: 0 } : {}),
      };
      await client.patchMeta(result.texture.id, { spriteSheet });
      entry.spriteSheet = spriteSheet;
    }
    imported.push(entry);
  }

  return { ok: true, assemble: true, imported, error: null };
}

export function texturesFromParticleOpenArtImport(imported = []) {
  const sprite = imported.find((row) => row.kind === 'sprite');
  const flipbook = imported.find((row) => row.kind === 'flipbook');
  return {
    spriteTextureId: sprite?.textureId || null,
    flipbookTextureId: flipbook?.textureId || null,
  };
}
