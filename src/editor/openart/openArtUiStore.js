/**
 * Phase 2H.1B — module-level OpenArt UI state.
 * Survives Asset Viewer / dock panel unmounts so in-flight jobs keep status.
 * Never stores credentials.
 */
import {
  approveOpenArtGeneration,
  downloadOpenArtJob,
  estimateOpenArtGeneration,
  fetchOpenArtModelForm,
  fetchOpenArtModels,
  fetchOpenArtStatus,
  importOpenArtStaging,
  importOpenArtVideo,
  openArtStagingPreviewUrl,
  startOpenArtCliLogin,
  waitOpenArtJob,
} from '../../io/openArtClient.js';
import {
  isOpenArtCliSubmittableMode,
  isOpenArtVideoMode,
  listModesForModel,
  listOpenArtCatalogModes,
  modelsSupportingMode,
  modelSupportsMode,
  openArtModeLabel,
  openArtNeedsReference,
} from '../../providers/openart/openArtModes.js';
import { flattenFormProperties } from '../../providers/openart/openArtFormSchema.js';
import { getAiAssetsUiState, setGenerationOrigin } from '../aiAssets/aiAssetsUiStore.js';
import { replaceTextureFile } from '../../io/assetFileApi.js';
import { makeParticleSheetTransparentPng } from '../particles/particleSheetTransparencyApply.js';
import { composeGenerationPrompt } from '../aiAssets/promptComposition.js';

export {
  listOpenArtCatalogModes,
  openArtModeLabel,
  openArtNeedsReference,
};

const LISTENERS = new Set();

const initialState = () => ({
  phase: 'idle', // idle|connecting|ready|estimating|estimated|awaitingApproval|submitting|running|completed|failed
  status: null,
  models: [],
  imageModels: [],
  videoModels: [],
  form: null,
  modelId: 'nano-banana-2',
  mode: 'text2image',
  prompt: '',
  formValues: {},
  referenceFileName: null,
  referenceStagingPath: null,
  referenceStagingId: null,
  estimate: null,
  job: null,
  staging: null,
  previewUrl: null,
  imported: null,
  error: null,
  errorCode: null,
  busy: false,
  /** Epoch ms when the current estimate/generate wait began (Result progress bar). */
  busyStartedAt: null,
  submitLocked: false,
  pollTimer: null,
  lastCredits: null,
});

function partitionModels(models) {
  const imageModels = models.filter((m) => Array.isArray(m.modes?.image) && m.modes.image.length);
  const videoModels = models.filter((m) => Array.isArray(m.modes?.video) && m.modes.video.length);
  return { imageModels, videoModels };
}

let state = initialState();

export function getOpenArtUiState() {
  return state;
}

export function subscribeOpenArtUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

function setState(patch) {
  state = { ...state, ...patch };
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore subscriber errors */ }
  }
}

function setError(err) {
  setState({
    phase: 'failed',
    busy: false,
    busyStartedAt: null,
    submitLocked: false,
    error: err?.message || String(err),
    errorCode: err?.code || null,
  });
}

export async function openArtLogin() {
  setState({ busy: true, error: null, errorCode: null });
  try {
    const result = await startOpenArtCliLogin();
    setState({
      busy: false,
      error: result.message || 'Complete browser sign-in, then Refresh.',
      errorCode: null,
    });
    return result;
  } catch (err) {
    setError(err);
    throw err;
  }
}

export async function openArtConnect() {
  setState({ phase: 'connecting', busy: true, error: null, errorCode: null });
  try {
    const status = await fetchOpenArtStatus();
    if (!status.ok) {
      setState({
        phase: 'failed',
        busy: false,
        status,
        error: status.error || 'OpenArt unavailable',
        errorCode: status.code || 'CLI_MISSING',
        lastCredits: null,
      });
      return status;
    }
    const modelsRes = await fetchOpenArtModels();
    const models = Array.isArray(modelsRes.models) ? modelsRes.models : [];
    const { imageModels, videoModels } = partitionModels(models);
    const catalogModes = listOpenArtCatalogModes(models);
    let mode = catalogModes.some((m) => m.mode === state.mode)
      ? state.mode
      : (catalogModes[0]?.mode || 'text2image');
    const pool = modelsSupportingMode(models, mode);
    const preferred = pool.find((m) => m.id === state.modelId)
      || pool.find((m) => m.id === 'nano-banana-2')
      || pool[0]
      || imageModels[0]
      || videoModels[0]
      || null;
    const modelId = preferred?.id || state.modelId;
    if (preferred && !modelSupportsMode(preferred, mode)) {
      mode = listModesForModel(preferred)[0]?.mode || mode;
    }
    setState({
      phase: 'ready',
      busy: false,
      status,
      models,
      imageModels,
      videoModels,
      modelId,
      mode,
      lastCredits: status.account?.credits ?? null,
      error: null,
      errorCode: null,
    });
    await openArtLoadForm(modelId, mode);
    return status;
  } catch (err) {
    setError(err);
    throw err;
  }
}

export async function openArtLoadForm(modelId = state.modelId, mode = state.mode) {
  try {
    const res = await fetchOpenArtModelForm(modelId, mode);
    const form = res.form || res;
    const defaults = {};
    // Flattened so models whose schema is a oneOf (Kling) still expose aspect/resolution/duration.
    const props = flattenFormProperties(form?.jsonSchema);
    for (const [key, schema] of Object.entries(props)) {
      if (key === 'prompt') continue;
      if (schema.default !== undefined) defaults[key] = schema.default;
    }
    // Image and video models offer different aspect ratios / resolutions, so switching media
    // starts those fields from the new schema's defaults instead of carrying an image value over.
    const sameMedia = !state.form || state.form.media === form?.media;
    setState({
      modelId,
      mode,
      form,
      formValues: { ...defaults, ...pickKnown(state.formValues, props, { sameMedia }) },
    });
    return form;
  } catch (err) {
    setState({ form: null, error: err.message, errorCode: err.code || null });
    throw err;
  }
}

/** Fields whose allowed values differ between image and video models. */
const MEDIA_SPECIFIC_KEYS = new Set(['aspectRatio', 'aspect_ratio', 'resolution', 'duration']);

/**
 * Keep a previous value only if the new schema still allows it. An enum that no longer lists the
 * value (e.g. image 3:4 on a video model that offers 16:9 / 9:16 / 1:1) falls back to the default.
 */
function pickKnown(values, props, { sameMedia = true } = {}) {
  const next = {};
  for (const [key, schema] of Object.entries(props || {})) {
    if (key === 'prompt') continue;
    const value = values?.[key];
    if (value === undefined) continue;
    if (!sameMedia && MEDIA_SPECIFIC_KEYS.has(key)) continue;
    if (Array.isArray(schema?.enum) && !schema.enum.includes(value)) continue;
    next[key] = value;
  }
  return next;
}

export function openArtSetPrompt(prompt) {
  setState({ prompt: String(prompt ?? ''), estimate: null, phase: state.phase === 'estimated' ? 'ready' : state.phase });
}

/** Clear a stale estimate (e.g. tiling options changed after Estimate). */
export function openArtClearEstimate() {
  if (!state.estimate && state.phase !== 'estimated') return state;
  setState({
    estimate: null,
    phase: state.phase === 'estimated' ? 'ready' : state.phase,
  });
  return state;
}

/**
 * Prompt actually submitted to OpenArt (editable prompt + composition options).
 * Provider-agnostic composition lives in aiAssets/promptComposition.js.
 */
export function getOpenArtComposedPrompt() {
  const composition = getAiAssetsUiState().promptComposition || {};
  return composeGenerationPrompt({
    prompt: state.prompt,
    tileHorizontal: composition.tileHorizontal,
    tileVertical: composition.tileVertical,
  });
}

function syncOriginFinalPrompt(finalPrompt) {
  const origin = getAiAssetsUiState().generationOrigin;
  if (!origin) return;
  setGenerationOrigin({ ...origin, finalPrompt });
}

/**
 * Seed OpenArt controls from a Concept Library prompt / concept (Generate Asset).
 * Does not spend credits. Caller still must Estimate → approve.
 */
export async function openArtApplySeed({
  prompt = '',
  modelId = null,
  mode = null,
  formValues = null,
  referenceFileName = null,
  referenceStagingPath = null,
  referenceStagingId = null,
} = {}) {
  if (modelId && modelId !== state.modelId) {
    await openArtSetModel(modelId);
  }
  if (mode && mode !== state.mode) {
    await openArtSetMode(mode);
  }
  openArtSetPrompt(prompt);
  if (formValues && typeof formValues === 'object') {
    setState({
      formValues: { ...state.formValues, ...formValues },
      estimate: null,
      phase: state.phase === 'estimated' ? 'ready' : state.phase,
    });
  }
  if (referenceStagingPath) {
    openArtSetReference({
      fileName: referenceFileName || 'concept-reference',
      stagingPath: referenceStagingPath,
      stagingId: referenceStagingId,
    });
  }
  return getOpenArtUiState();
}

export function openArtSetFormValue(key, value) {
  setState({
    formValues: { ...state.formValues, [key]: value },
    estimate: null,
    phase: state.phase === 'estimated' ? 'ready' : state.phase,
  });
}

export async function openArtSetModel(modelId) {
  const model = state.models.find((m) => m.id === modelId)
    || state.imageModels.find((m) => m.id === modelId)
    || state.videoModels.find((m) => m.id === modelId);
  const modes = listModesForModel(model).map((m) => m.mode);
  const mode = modes.includes(state.mode) ? state.mode : (modes[0] || 'text2image');
  const keepRef = openArtNeedsReference(mode);
  setState({
    modelId,
    mode,
    estimate: null,
    referenceFileName: keepRef ? state.referenceFileName : null,
    referenceStagingPath: keepRef ? state.referenceStagingPath : null,
    referenceStagingId: keepRef ? state.referenceStagingId : null,
  });
  await openArtLoadForm(modelId, mode);
}

export async function openArtSetMode(mode) {
  const pool = modelsSupportingMode(state.models, mode);
  let modelId = state.modelId;
  if (!pool.some((m) => m.id === modelId)) {
    modelId = pool[0]?.id || state.modelId;
  }
  const keepRef = openArtNeedsReference(mode);
  setState({
    mode,
    modelId,
    estimate: null,
    referenceFileName: keepRef ? state.referenceFileName : null,
    referenceStagingPath: keepRef ? state.referenceStagingPath : null,
    referenceStagingId: keepRef ? state.referenceStagingId : null,
  });
  await openArtLoadForm(modelId, mode);
}

export function openArtSetReference({
  fileName = null,
  stagingPath = null,
  stagingId = null,
} = {}) {
  setState({
    referenceFileName: fileName,
    referenceStagingPath: stagingPath,
    referenceStagingId: stagingId,
    estimate: null,
    phase: state.phase === 'estimated' ? 'ready' : state.phase,
  });
}

export async function openArtEstimate() {
  if (state.busy || state.submitLocked) return null;
  if (openArtNeedsReference(state.mode) && !state.referenceStagingPath) {
    const err = new Error(
      state.mode === 'image2video'
        ? 'Add a reference image for Image to video before estimating'
        : 'Add a reference image for Image to image before estimating',
    );
    err.code = 'INVALID_IMAGE';
    setError(err);
    throw err;
  }
  setState({
    phase: 'estimating',
    busy: true,
    busyStartedAt: Date.now(),
    error: null,
    errorCode: null,
  });
  try {
    const video = isOpenArtVideoMode(state.mode);
    const aspectRatio = state.formValues.aspectRatio || (video ? '16:9' : '1:1');
    const resolution = state.formValues.resolution || (video ? '720p' : '1K');
    const duration = state.formValues.duration ?? null;
    const composedPrompt = getOpenArtComposedPrompt();
    const estimate = await estimateOpenArtGeneration({
      prompt: composedPrompt,
      modelId: state.modelId,
      mode: state.mode,
      aspectRatio,
      resolution,
      duration,
      imagePaths: state.referenceStagingPath ? [state.referenceStagingPath] : null,
      formValues: state.formValues,
    });
    syncOriginFinalPrompt(composedPrompt);
    setState({
      phase: 'estimated',
      busy: false,
      busyStartedAt: null,
      estimate,
      error: null,
    });
    return estimate;
  } catch (err) {
    setError(err);
    throw err;
  }
}

/**
 * Explicit spend path. Caller must pass confirmSpend:true after UI approval.
 * Prevents duplicate submissions via submitLocked.
 */
export async function openArtGenerate({ confirmSpend = false } = {}) {
  if (!state.estimate?.estimateId) {
    const err = new Error('Estimate the cost before generating');
    err.code = 'ESTIMATE_REQUIRED';
    setError(err);
    throw err;
  }
  if (!isOpenArtCliSubmittableMode(state.mode) || state.estimate?.cliSubmittable === false) {
    const err = new Error(
      `OpenArt CLI cannot submit “${openArtModeLabel(state.mode)}” yet — Estimate only`,
    );
    err.code = 'MODE_NOT_CLI_SUBMITTABLE';
    setError(err);
    throw err;
  }
  if (confirmSpend !== true) {
    const err = new Error('Paid generation requires explicit approval');
    err.code = 'APPROVAL_REQUIRED';
    setError(err);
    throw err;
  }
  if (state.submitLocked || state.busy) {
    const err = new Error('A generation is already in progress');
    err.code = 'DUPLICATE_SUBMIT';
    throw err;
  }

  const promptTemplateId = currentPromptTemplateId();
  setState({
    phase: 'submitting',
    busy: true,
    busyStartedAt: Date.now(),
    submitLocked: true,
    error: null,
    imported: null,
    staging: null,
    previewUrl: null,
  });

  try {
    const gen = await approveOpenArtGeneration({
      estimateId: state.estimate.estimateId,
      confirmSpend: true,
    });
    setState({
      phase: 'running',
      busy: true,
      // Keep busyStartedAt from submit so the bar keeps crawling through the wait.
      job: {
        jobId: gen.jobId,
        generationId: gen.generationId,
        status: 'submitted',
        media: gen.media || null,
        mode: gen.mode || state.mode,
      },
    });
    // Prefer wait (single CLI poll) over client retry loops that could look like re-submit.
    // Video jobs are slower — raise the CLI wait timeout.
    const waited = await waitOpenArtJob({
      jobId: gen.jobId,
      generationId: gen.generationId,
      timeout: isOpenArtVideoMode(state.mode) ? '10m' : '5m',
    });
    setState({
      phase: waited.job?.status === 'failed' ? 'failed' : 'running',
      job: waited.job,
      error: waited.job?.status === 'failed' ? (waited.job.error || 'Generation failed') : null,
    });
    if (waited.job?.status === 'failed') {
      // Spent estimate cannot be reused — clear so the next Generate re-estimates.
      setState({
        busy: false,
        busyStartedAt: null,
        submitLocked: false,
        estimate: null,
      });
      await openArtRefreshCredits();
      return waited;
    }

    const downloaded = await downloadOpenArtJob({ jobId: gen.jobId });
    const stagingId = downloaded.staging?.stagingId;
    setState({
      phase: 'completed',
      busy: false,
      busyStartedAt: null,
      submitLocked: false,
      // Clear spent estimate so a second Generate gets a fresh cost estimate.
      estimate: null,
      staging: downloaded.staging && { ...downloaded.staging, promptTemplateId },
      job: downloaded.job || waited.job,
      previewUrl: stagingId ? openArtStagingPreviewUrl(stagingId) : null,
    });
    await openArtRefreshCredits();
    return downloaded;
  } catch (err) {
    // One approval, one paid run: the next Generate needs a fresh estimate.
    setState({
      submitLocked: false,
      estimate: null,
    });
    setError(err);
    await openArtRefreshCredits().catch(() => {});
    throw err;
  }
}

export async function openArtRefreshCredits() {
  try {
    const status = await fetchOpenArtStatus();
    if (status.ok) {
      setState({
        status,
        lastCredits: status.account?.credits ?? state.lastCredits,
      });
    }
    return status;
  } catch {
    return null;
  }
}

function currentPromptTemplateId() {
  const ai = getAiAssetsUiState();
  return ai.selectedPromptTemplateId || ai.generationOrigin?.promptTemplateId || null;
}

async function knockOutTransparentCloudPlate(imported, staging) {
  // The picture keeps the template it was generated with; the picker may have moved on since.
  const templateId = staging?.promptTemplateId !== undefined
    ? staging.promptTemplateId
    : currentPromptTemplateId();
  if (templateId !== 'transparent_clouds') return;
  const id = imported?.texture?.id;
  const url = imported?.previewUrl
    || (imported?.texture?.path ? `/assets/${imported.texture.path}` : null);
  if (!id || !url) return;
  const res = await fetch(url);
  if (!res.ok) return;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const converted = await makeParticleSheetTransparentPng(bytes, { keepExistingAlpha: true });
  if (!converted) return;
  await replaceTextureFile(id, new Blob([converted], { type: 'image/png' }));
}

export async function openArtImportTexture({ folder = null } = {}) {
  if (!state.staging?.stagingId) throw new Error('No staged result to import');
  if (state.staging?.media === 'video') {
    throw new Error('Staging result is video — use Import to Videos');
  }
  setState({ busy: true, error: null });
  try {
    const { staging } = state;
    let imported = await importOpenArtStaging({
      stagingId: staging.stagingId,
      createMaterial: false,
      textureName: suggestName(state.prompt, 'OpenArt Texture'),
      folder,
    });
    // The texture is saved by now, so a failed clean-up must not read as a failed import.
    try {
      await knockOutTransparentCloudPlate(imported, staging);
    } catch (err) {
      imported = { ...imported, cleanupError: err?.message || String(err) };
    }
    setState({ busy: false, imported: { ...imported, kind: 'texture' } });
    return imported;
  } catch (err) {
    setError(err);
    throw err;
  }
}

export async function openArtImportVideo({ folder = null } = {}) {
  if (!state.staging?.stagingId) throw new Error('No staged result to import');
  if (state.staging?.media === 'image') {
    throw new Error('Staging result is an image — use Import Texture');
  }
  setState({ busy: true, error: null });
  try {
    const imported = await importOpenArtVideo({
      stagingId: state.staging.stagingId,
      // A clip sent from Videos/ keeps its name; the import is always a new asset, never an overwrite.
      videoName: state.staging.sourceAssetName
        ? `${state.staging.sourceAssetName} (edited)`
        : suggestName(state.prompt, 'OpenArt Video'),
      folder: folder || 'Videos',
    });
    setState({ busy: false, imported: { ...imported, kind: 'video' } });
    return imported;
  } catch (err) {
    setError(err);
    throw err;
  }
}

export async function openArtCreateMaterial({ folder = null, materialFolder = null } = {}) {
  if (!state.staging?.stagingId) throw new Error('No staged result to import');
  setState({ busy: true, error: null });
  try {
    const imported = await importOpenArtStaging({
      stagingId: state.staging.stagingId,
      createMaterial: true,
      textureName: suggestName(state.prompt, 'OpenArt Texture'),
      materialName: suggestName(state.prompt, 'OpenArt Material'),
      folder,
      materialFolder,
    });
    setState({ busy: false, imported: { ...imported, kind: 'material' } });
    return imported;
  } catch (err) {
    setError(err);
    throw err;
  }
}

/**
 * A video edit rewrote the staging file: swap in the new meta and bust the preview cache.
 * Used by `openArtVideoEdit.js`; the edit itself never goes through the paid-generation path.
 */
export function openArtSetEditedStaging(staging) {
  const stagingId = staging?.stagingId;
  setState({
    staging,
    previewUrl: stagingId
      ? openArtStagingPreviewUrl(stagingId, `${staging.editVersion || 0}-${Date.now()}`)
      : null,
    imported: null,
  });
}

/**
 * Show a staged video that did not come from a generation (a project Videos/ clip sent to edit).
 * Switches to a video Mode so the Result Preview shows the video layout and edit tools; it does not
 * load the model form (Connect does that), so it also works while OpenArt is not signed in.
 */
export function openArtShowStagedVideo(staging) {
  const stagingId = staging?.stagingId;
  setState({
    mode: isOpenArtVideoMode(state.mode) ? state.mode : 'text2video',
    staging,
    previewUrl: stagingId
      ? openArtStagingPreviewUrl(stagingId, `${staging.editVersion || 0}-${Date.now()}`)
      : null,
    job: null,
    estimate: null,
    imported: null,
    busy: false,
    error: null,
    errorCode: null,
  });
}

/** Busy flag for local (non-paid) edits so Import / Discard wait for them. */
export function openArtSetLocalBusy(busy) {
  setState({ busy: Boolean(busy) });
}

export function openArtDiscardResult() {
  setState({
    phase: state.status?.ok ? 'ready' : state.phase,
    estimate: null,
    job: null,
    staging: null,
    previewUrl: null,
    imported: null,
    error: null,
    errorCode: null,
    busy: false,
    submitLocked: false,
  });
}

export function openArtResetSession() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state = initialState();
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

function suggestName(prompt, fallback) {
  const cleaned = String(prompt || '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ');
  return cleaned ? `OpenArt ${cleaned}` : fallback;
}

/** Test helper */
export function __testSetOpenArtUiState(patch) {
  setState(patch);
}

/** Browser acceptance hook (dev harness). Never stores credentials. */
if (typeof window !== 'undefined') {
  window.__bloodboundOpenArtUi = {
    get: getOpenArtUiState,
    composedPrompt: getOpenArtComposedPrompt,
    clearEstimate: openArtClearEstimate,
    connect: openArtConnect,
    estimate: openArtEstimate,
    generate: openArtGenerate,
    discard: openArtDiscardResult,
    reset: openArtResetSession,
    setPrompt: openArtSetPrompt,
    applySeed: openArtApplySeed,
    __testSet: __testSetOpenArtUiState,
  };
}
