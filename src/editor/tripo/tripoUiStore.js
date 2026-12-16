/**
 * Tripo AI Assets UI store. Generate always goes through confirmSpend on the server.
 */
import { DEFAULT_TRIPO_MODE, getTripoMode } from '../../providers/tripo/tripoModes.js';
import {
  DEFAULT_TRIPO_MODEL,
  TRIPO_CHARACTER_HEIGHT_METERS,
  sanitizeTripoFormForModel,
} from '../../providers/tripo/tripoModels.js';
import {
  defaultTripoFormValues,
  tripoPresetForCategory,
} from '../../providers/tripo/tripoFormSchema.js';
import {
  getCharacterStatureMeters,
  getCharacterStatureMetersFromSettings,
  resolveCharacterStatureMeters,
  loadLastCharacterHeightAge,
  saveLastCharacterHeightAge,
} from '../../core/characterHeightPresets.js';
import { loadEditorSettings } from '../editorSettingsPrefs.js';
import {
  estimateTripo,
  fetchTripoStatus,
  generateTripo,
  importTripoMesh,
  loginTripo,
  recoverTripoJob,
  restoreTripoSeed,
  topupTripo,
  tripoStagingPreviewUrl,
  uploadTripoReference,
} from '../../io/tripoClient.js';

const listeners = new Set();

function initialCharacterAge() {
  return loadLastCharacterHeightAge();
}

function settingsHeightOverrides() {
  try {
    return loadEditorSettings();
  } catch {
    return null;
  }
}

function initialCharacterHeightMeters() {
  return getCharacterStatureMetersFromSettings(initialCharacterAge(), settingsHeightOverrides());
}

let state = {
  phase: 'idle',
  status: null,
  loginDevice: null,
  error: null,
  errorCode: null,
  mode: DEFAULT_TRIPO_MODE,
  model: DEFAULT_TRIPO_MODEL,
  prompt: '',
  formValues: defaultTripoFormValues(),
  reference: null,
  /** Absolute path to a staged mesh for processing / animation modes. */
  meshInput: null,
  estimate: null,
  job: null,
  busy: false,
  characterAge: initialCharacterAge(),
  characterHeightMeters: initialCharacterHeightMeters(),
  /** True once Height was typed by hand; otherwise Height follows Age + Settings eyes. */
  characterHeightUserSet: false,
};

function emit() {
  for (const listener of listeners) listener(state);
}

function setState(patch) {
  state = { ...state, ...patch };
  emit();
}

export function getTripoUiState() {
  return state;
}

export function subscribeTripoUi(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function tripoSetMode(mode) {
  setState({ mode, estimate: null });
}

export function tripoSetModel(model) {
  setState({
    model,
    formValues: sanitizeTripoFormForModel(state.formValues, model),
    estimate: null,
  });
}

export function tripoSetPrompt(prompt) {
  setState({ prompt, estimate: null });
}

export function tripoSetFormValue(key, value) {
  let next = { ...state.formValues, [key]: value };
  if (key === 'asset_category' && value !== 'character') {
    next.pose_mode = '';
    next.include_objects = false;
  }
  if (key === 'topology' && value === 'quad') {
    next.format = 'FBX';
  }
  next = sanitizeTripoFormForModel(next, state.model);
  if (key === 'asset_category' && value === 'character') {
    const age = loadLastCharacterHeightAge();
    setState({
      formValues: next,
      characterAge: age,
      characterHeightMeters: getCharacterStatureMetersFromSettings(age, settingsHeightOverrides()),
      characterHeightUserSet: false,
      estimate: null,
    });
    return;
  }
  setState({
    formValues: next,
    estimate: null,
  });
}

/**
 * @param {string} ageId
 * @param {{ adult?: number, teenager?: number, child?: number }|null} [overrides]
 */
export function tripoSetCharacterAge(ageId, overrides = null) {
  const id = saveLastCharacterHeightAge(ageId);
  setState({
    characterAge: id,
    characterHeightMeters: getCharacterStatureMeters(id, overrides),
    characterHeightUserSet: false,
  });
}

export function tripoSetCharacterHeightMeters(meters) {
  const n = Number(meters);
  setState({
    characterHeightMeters: Number.isFinite(n) && n > 0.1
      ? n
      : (state.characterHeightMeters || TRIPO_CHARACTER_HEIGHT_METERS),
    characterHeightUserSet: true,
  });
}

export function tripoApplyPreset(presetOrCategory) {
  const category = typeof presetOrCategory === 'string'
    ? presetOrCategory
    : (presetOrCategory?.asset_category || 'prop');
  const base = tripoPresetForCategory(category);
  const extra = typeof presetOrCategory === 'object' && presetOrCategory
    ? presetOrCategory
    : {};
  const merged = {
    ...state.formValues,
    ...base,
    ...extra,
  };
  const modelId = extra.model || base.model || state.model;
  const patch = {
    model: modelId,
    formValues: sanitizeTripoFormForModel(merged, modelId),
    estimate: null,
  };
  if (category === 'character') {
    const age = loadLastCharacterHeightAge();
    patch.characterAge = age;
    patch.characterHeightMeters = getCharacterStatureMetersFromSettings(age, settingsHeightOverrides());
    patch.characterHeightUserSet = false;
  }
  setState(patch);
}

export function tripoSetReference(reference) {
  setState({ reference, estimate: null });
}

export function tripoClearReference() {
  setState({ reference: null, estimate: null });
}

export function tripoSetMeshInput(meshInput) {
  setState({ meshInput, estimate: null });
}

export function tripoClearMeshInput() {
  setState({ meshInput: null, estimate: null });
}

function resolveInputPath() {
  const mode = getTripoMode(state.mode);
  if (mode.needsModel) {
    return state.meshInput?.absolutePath
      || state.job?.modelAbsolutePath
      || '';
  }
  if (mode.needsImage) {
    return state.reference?.absolutePath || '';
  }
  return '';
}

export async function tripoUploadReferenceFile(file) {
  setState({ busy: true, error: null });
  try {
    const uploaded = await uploadTripoReference(file);
    const reference = {
      stagingPath: uploaded.relativePath,
      absolutePath: uploaded.absolutePath,
      previewUrl: uploaded.previewUrl,
      title: file.name || 'Reference',
      source: 'file',
    };
    setState({ busy: false, reference, estimate: null });
    return reference;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'UPLOAD_FAILED' });
    throw err;
  }
}

/**
 * Reload the latest staged job (facing / height normalize on disk) and refresh preview URL.
 * Safe to call while a result is already open — cache-busts the GLB after scale fixes.
 */
export async function tripoRefreshStagingJob() {
  try {
    const recovered = await recoverTripoJob();
    if (!recovered?.job?.modelRelativePath) return null;
    const rel = recovered.job.modelRelativePath;
    const form = recovered.job.estimate?.form;
    const job = {
      ...recovered.job,
      phase: 'succeeded',
      modelUrl: /\.(glb|gltf)$/i.test(rel)
        ? tripoStagingPreviewUrl(rel, { cacheBust: recovered.job.updatedAt || Date.now() })
        : null,
    };
    const patch = {
      job,
      meshInput: job.modelAbsolutePath
        ? {
          absolutePath: job.modelAbsolutePath,
          relativePath: job.modelRelativePath,
          title: state.meshInput?.title || 'Recovered Tripo mesh',
        }
        : state.meshInput,
    };
    if (form && typeof form === 'object') {
      patch.formValues = sanitizeTripoFormForModel(
        { ...state.formValues, ...form },
        state.model,
      );
    }
    if (state.phase === 'ready' || state.phase === 'idle' || state.phase === 'completed') {
      patch.phase = 'completed';
    }
    setState(patch);
    return job;
  } catch {
    return null;
  }
}

export async function tripoConnect() {
  setState({ phase: 'connecting', error: null, errorCode: null });
  try {
    const status = await fetchTripoStatus();
    // Always recover so facing / height normalize rewrites oversized staged GLBs.
    let job = state.job;
    try {
      const refreshed = await tripoRefreshStagingJob();
      if (refreshed) job = refreshed;
    } catch {
      /* keep whatever is in memory */
    }
    const hasResult = job?.phase === 'succeeded' && Boolean(job.modelUrl || job.modelRelativePath);
    setState({
      status,
      loginDevice: status.loginDevice || (status.ok ? null : state.loginDevice),
      phase: status.ok ? (hasResult ? 'completed' : 'ready') : 'idle',
      job: job || null,
      meshInput: job?.modelAbsolutePath
        ? {
          absolutePath: job.modelAbsolutePath,
          relativePath: job.modelRelativePath,
          title: 'Recovered Tripo mesh',
        }
        : state.meshInput,
      error: status.ok ? null : (status.detail || 'Tripo is not signed in'),
      errorCode: status.code || null,
    });
    return status;
  } catch (err) {
    setState({ phase: 'failed', error: err.message, errorCode: err.code || 'STATUS_FAILED' });
    throw err;
  }
}

export async function tripoLogin() {
  setState({ busy: true, error: null, errorCode: null });
  try {
    const result = await loginTripo();
    setState({
      busy: false,
      loginDevice: result.loginDevice || {
        userCode: result.userCode,
        verificationUrl: result.verificationUrl,
        region: result.region,
      },
      error: null,
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'LOGIN_FAILED' });
    throw err;
  }
}

function estimateBody(overrides = {}) {
  const form = { ...(overrides.form || state.formValues) };
  if (form.asset_category === 'character') {
    form.character_age = state.characterAge || 'adult';
    form.character_height_meters = resolveCharacterStatureMeters({
      userSet: state.characterHeightUserSet,
      userMeters: state.characterHeightMeters,
      ageId: form.character_age,
      settings: settingsHeightOverrides(),
    });
  }
  return {
    mode: overrides.mode || state.mode,
    model: overrides.model || state.model,
    prompt: overrides.prompt != null ? overrides.prompt : state.prompt,
    form,
    inputPath: overrides.inputPath != null ? overrides.inputPath : resolveInputPath(),
  };
}

export async function tripoEstimate() {
  setState({ busy: true, phase: 'estimating', error: null, errorCode: null });
  try {
    const result = await estimateTripo(estimateBody());
    setState({ busy: false, phase: 'estimated', estimate: result.estimate });
    return result.estimate;
  } catch (err) {
    setState({ busy: false, phase: 'failed', error: err.message, errorCode: err.code || 'ESTIMATE_FAILED' });
    throw err;
  }
}

function jobFromGenerateResult(result) {
  const modelUrl = result.modelRelativePath && /\.(glb|gltf)$/i.test(result.modelRelativePath)
    ? tripoStagingPreviewUrl(result.modelRelativePath, {
      cacheBust: result.updatedAt || Date.now(),
    })
    : null;
  return {
    ...result,
    modelUrl,
    phase: 'succeeded',
  };
}

export async function tripoGenerate({ confirmSpend = false } = {}) {
  if (confirmSpend !== true) {
    const err = new Error('Paid Tripo generation requires explicit spend approval');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  if (!state.estimate?.estimateId || state.estimate.spent) {
    const err = new Error('Estimate this Tripo task before generating');
    err.code = 'NO_ESTIMATE';
    throw err;
  }
  setState({ busy: true, phase: 'submitting', error: null });
  try {
    const result = await generateTripo({
      estimateId: state.estimate.estimateId,
      confirmSpend: true,
      inputPath: resolveInputPath() || state.estimate.inputPath || '',
    });
    const job = jobFromGenerateResult(result);
    setState({
      busy: false,
      phase: 'completed',
      job,
      meshInput: job.modelAbsolutePath
        ? {
          absolutePath: job.modelAbsolutePath,
          relativePath: job.modelRelativePath,
          title: 'Latest Tripo mesh',
        }
        : state.meshInput,
      estimate: { ...state.estimate, spent: true },
    });
    return result;
  } catch (err) {
    setState({ busy: false, phase: 'failed', error: err.message, errorCode: err.code || 'GENERATE_FAILED' });
    throw err;
  }
}

/**
 * Free rig-check then paid Auto-rig against the current staged mesh.
 * Caller must pass confirmSpend after the user approves spend for the rig step.
 */
export async function tripoAutoRig({ confirmSpend = false } = {}) {
  if (confirmSpend !== true) {
    const err = new Error('Paid Tripo Auto-rig requires explicit spend approval');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const meshPath = state.job?.modelAbsolutePath || state.meshInput?.absolutePath;
  if (!meshPath) {
    const err = new Error('Auto-rig needs a staged Tripo mesh first');
    err.code = 'NO_MODEL';
    throw err;
  }
  const meshInput = {
    absolutePath: meshPath,
    relativePath: state.job?.modelRelativePath || state.meshInput?.relativePath || '',
    title: state.meshInput?.title || 'Staged mesh',
  };
  const priorMode = state.mode;
  setState({
    busy: true,
    error: null,
    errorCode: null,
    meshInput,
    mode: 'rig-check',
    phase: 'submitting',
  });
  try {
    const checkEstimate = await estimateTripo(estimateBody({
      mode: 'rig-check',
      inputPath: meshPath,
    }));
    await generateTripo({
      estimateId: checkEstimate.estimate.estimateId,
      confirmSpend: true,
      inputPath: meshPath,
    });

    setState({ mode: 'rig', phase: 'estimating', busy: true, error: null });
    const rigEstimate = await estimateTripo(estimateBody({
      mode: 'rig',
      inputPath: meshPath,
    }));
    setState({ estimate: rigEstimate.estimate, phase: 'submitting', busy: true });
    const result = await generateTripo({
      estimateId: rigEstimate.estimate.estimateId,
      confirmSpend: true,
      inputPath: meshPath,
    });
    const job = jobFromGenerateResult(result);
    setState({
      busy: false,
      phase: 'completed',
      mode: 'rig',
      job,
      meshInput: job.modelAbsolutePath
        ? {
          absolutePath: job.modelAbsolutePath,
          relativePath: job.modelRelativePath,
          title: 'Rigged Tripo mesh',
        }
        : meshInput,
      estimate: { ...rigEstimate.estimate, spent: true },
    });
    return result;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      mode: priorMode,
      error: err.message,
      errorCode: err.code || 'AUTORIG_FAILED',
    });
    throw err;
  }
}

export async function tripoTopup() {
  setState({ busy: true, error: null });
  try {
    const result = await topupTripo();
    setState({ busy: false });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'TOPUP_FAILED' });
    throw err;
  }
}

export async function tripoImportModel({
  name,
  folder = null,
  textureFolder = null,
  heightMeters = null,
} = {}) {
  if (!state.job?.modelRelativePath) {
    const err = new Error('No Tripo GLB in staging to import');
    err.code = 'NO_MODEL';
    throw err;
  }
  setState({ busy: true, error: null });
  try {
    const result = await importTripoMesh({
      relativePath: state.job.modelRelativePath,
      name: name || state.prompt || 'Tripo Model',
      folder,
      textureFolder,
      character: state.formValues?.asset_category === 'character'
        || state.job?.estimate?.form?.asset_category === 'character'
        || state.job?.estimate?.mode === 'rig'
        || state.job?.estimate?.mode === 'retarget',
      heightMeters,
      meshyFacingYaw: state.job?.meshyFacingYaw === true,
      meshyFacingYawVersion: Number(state.job?.meshyFacingYawVersion) || 0,
    });
    setState({
      busy: false,
      job: {
        ...state.job,
        importedAssetId: result.asset?.id || null,
        importedAssetName: result.asset?.name || name || null,
        importedHasSkinned: result.asset?.meta?.hasSkinned === true,
      },
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'IMPORT_FAILED' });
    throw err;
  }
}

export async function tripoDiscardResult() {
  setState({
    busy: true,
    estimate: null,
    meshInput: null,
    error: null,
    errorCode: null,
  });
  try {
    const restored = await restoreTripoSeed();
    const raw = restored?.job || null;
    if (raw?.modelRelativePath) {
      const rel = raw.modelRelativePath;
      const job = {
        ...raw,
        phase: 'succeeded',
        modelUrl: /\.(glb|gltf)$/i.test(rel)
          ? tripoStagingPreviewUrl(rel, { cacheBust: raw.updatedAt || Date.now() })
          : null,
      };
      setState({
        job,
        busy: false,
        phase: 'completed',
      });
      return job;
    }
  } catch {
    /* fall through to empty */
  }
  setState({
    job: null,
    busy: false,
    phase: state.status?.ok ? 'ready' : 'idle',
  });
  return null;
}
