/**
 * Meshy Image-to-3D UI store — mirrors OpenArt spend-safety patterns.
 */
import {
  approveMeshyGeneration,
  approveMeshyRigging,
  createMeshyEstimate,
  createMeshyRigEstimate,
  discardMeshyJob,
  fetchMeshyCatalog,
  fetchMeshyStatus,
  importMeshyMesh,
  pollMeshyJob,
  recoverMeshyJob,
  recoverMeshyJobs,
  startMeshyCliLogin,
  startMeshyCliLogout,
  uploadMeshyReference,
} from '../../io/meshyClient.js';
import {
  GAME_CHARACTER_PRESET,
  GAME_PROP_PRESET,
  createDefaultMeshyFormValues,
  estimateImageTo3dCredits,
  presetForAssetCategory,
} from '../../providers/meshy/meshyModels.js';
import {
  MESHY_RIG_DEFAULT_HEIGHT_METERS,
  estimateRiggingCredits,
  summarizeRiggingSettings,
} from '../../providers/meshy/meshyRigging.js';
import {
  getCharacterStatureMeters,
  getCharacterStatureMetersFromSettings,
  resolveCharacterStatureMeters,
  loadLastCharacterHeightAge,
  saveLastCharacterHeightAge,
} from '../../core/characterHeightPresets.js';
import { loadEditorSettings } from '../editorSettingsPrefs.js';

const LISTENERS = new Set();

const initialForm = () => ({ ...createDefaultMeshyFormValues() });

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

function initialRigHeightMeters() {
  return getCharacterStatureMetersFromSettings(initialCharacterAge(), settingsHeightOverrides());
}

let state = {
  phase: 'idle', // idle | connecting | ready | estimating | awaiting_approval | submitting | running | succeeded | failed
  busy: false,
  status: null,
  catalog: null,
  formValues: initialForm(),
  reference: null, // { stagingPath, previewUrl, title, source }
  estimate: null,
  job: null,
  imported: null,
  error: null,
  errorCode: null,
  localCreditEstimate: null,
  loginDevice: null, // { userCode, verificationUrl, flowId } while device sign-in is pending
  /** Adult / Teenager / Child — Character category only. */
  characterAge: initialCharacterAge(),
  /** Auto-rig / import standing height (meters). */
  rigHeightMeters: initialRigHeightMeters(),
  /** True once Height was typed by hand; otherwise Height follows Age + Settings eyes. */
  rigHeightUserSet: false,
  rigEstimate: null,
  rigJob: null,
};

/** Height that preview, Auto-rig and Import all share. */
export function effectiveRigHeightMeters(s = state) {
  return resolveCharacterStatureMeters({
    userSet: s.rigHeightUserSet,
    userMeters: s.rigHeightMeters,
    ageId: s.characterAge,
    settings: settingsHeightOverrides(),
  });
}

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

function setState(patch) {
  state = { ...state, ...patch };
  emit();
  return state;
}

export function getMeshyUiState() {
  return state;
}

export function subscribeMeshyUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function __testResetMeshyUi() {
  state = {
    phase: 'idle',
    busy: false,
    status: null,
    catalog: null,
    formValues: initialForm(),
    reference: null,
    estimate: null,
    job: null,
    imported: null,
    error: null,
    errorCode: null,
    localCreditEstimate: null,
    loginDevice: null,
    characterAge: initialCharacterAge(),
    rigHeightMeters: initialRigHeightMeters(),
    rigHeightUserSet: false,
    rigEstimate: null,
    rigJob: null,
  };
  emit();
}

/**
 * @param {string} ageId
 * @param {{ adult?: number, teenager?: number, child?: number }|null} [overrides]
 */
export function meshySetCharacterAge(ageId, overrides = null) {
  const id = saveLastCharacterHeightAge(ageId);
  setState({
    characterAge: id,
    rigHeightMeters: getCharacterStatureMeters(id, overrides),
    rigHeightUserSet: false,
    rigEstimate: null,
  });
}

export function meshySetRigHeight(meters) {
  const n = Number(meters);
  setState({
    rigHeightMeters: Number.isFinite(n) && n > 0 ? n : MESHY_RIG_DEFAULT_HEIGHT_METERS,
    rigHeightUserSet: true,
    rigEstimate: null,
  });
}

function rigSourceSettings() {
  const sourceJob = state.job;
  const settings = {
    height_meters: effectiveRigHeightMeters() || MESHY_RIG_DEFAULT_HEIGHT_METERS,
    animation_type: 'biped',
  };
  if (sourceJob?.taskId && sourceJob.resource !== 'rigging') {
    settings.input_task_id = sourceJob.taskId;
  } else if (sourceJob?.stagingGlbPath || sourceJob?.modelUrl) {
    // Prefer task id; fallback uses absolute path resolved on server from staging relative.
    const rel = sourceJob.stagingGlbPath;
    if (rel) settings.model_url = rel;
  }
  return settings;
}

function refreshLocalEstimate(formValues = state.formValues) {
  const quote = estimateImageTo3dCredits(formValues);
  return quote.ok ? quote : null;
}

export async function meshyConnect() {
  setState({ busy: true, phase: 'connecting', error: null, errorCode: null });
  try {
    const [status, catalog] = await Promise.all([
      fetchMeshyStatus(),
      fetchMeshyCatalog().catch(() => null),
    ]);
    const recovered = await recoverMeshyJobs().catch(() => null);
    let job = state.job;
    if (!job && recovered?.jobs?.length) {
      // Prefer latest.json / newest updatedAt — readdir order used to restore an old GLB.
      const activeId = recovered.latestJobId
        || recovered.jobs.find((j) => j.phase === 'pending' || j.phase === 'running')?.jobId
        || recovered.jobs.find((j) => j.phase === 'succeeded' && j.stagingGlbPath)?.jobId
        || recovered.jobs.find((j) => j.phase === 'succeeded')?.jobId;
      if (activeId) {
        try {
          const polled = await recoverMeshyJob({ jobId: activeId });
          job = polled.job;
        } catch {
          // ignore
        }
      }
    }
    // Never wipe in-progress form edits on connect/refresh. Seed from catalog
    // defaults only when the form is still the untouched session default.
    const formValues = shouldSeedFormFromCatalog(state.formValues, catalog)
      ? { ...createDefaultMeshyFormValues(), ...(catalog?.defaults || {}) }
      : state.formValues;
    setState({
      busy: false,
      phase: status.ok ? (job?.phase === 'succeeded' ? 'succeeded' : 'ready') : 'failed',
      status,
      catalog,
      formValues,
      job: job || null,
      localCreditEstimate: refreshLocalEstimate(formValues),
      error: status.ok ? null : status.error,
      errorCode: status.ok ? null : status.code,
      loginDevice: status.ok ? null : state.loginDevice,
    });
    return state;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'CONNECT_FAILED',
    });
    throw err;
  }
}

/** Opens Meshy CLI browser (or device) sign-in. */
export async function meshyLogin({ device = true } = {}) {
  setState({ busy: true, error: null, errorCode: null, loginDevice: null });
  try {
    const result = await startMeshyCliLogin({ device });
    setState({
      busy: false,
      error: null,
      errorCode: null,
      loginDevice: result?.userCode
        ? {
          userCode: result.userCode,
          verificationUrl: result.verificationUrl || null,
          flowId: result.flowId || null,
        }
        : null,
      // Keep a soft status line so the panel explains what to do next.
      phase: state.phase === 'ready' ? state.phase : 'awaiting_login',
    });
    return result;
  } catch (err) {
    setState({
      busy: false,
      error: err.message,
      errorCode: err.code || 'LOGIN_FAILED',
      loginDevice: null,
    });
    throw err;
  }
}

export async function meshyLogout() {
  setState({ busy: true, error: null, errorCode: null });
  try {
    await startMeshyCliLogout({ all: false });
    const status = await fetchMeshyStatus();
    setState({
      busy: false,
      status,
      phase: 'failed',
      error: status.error || 'Disconnected',
      errorCode: status.code || 'AUTH_FAILED',
    });
    return status;
  } catch (err) {
    setState({
      busy: false,
      error: err.message,
      errorCode: err.code || 'LOGOUT_FAILED',
    });
    throw err;
  }
}

/** True when form still matches the session default prop preset (safe to seed). */
export function shouldSeedFormFromCatalog(formValues, catalog) {
  if (!catalog?.defaults) return false;
  const current = formValues || {};
  const baseline = createDefaultMeshyFormValues();
  const keys = [
    'asset_category', 'model_type', 'ai_model', 'target_polycount', 'topology',
    'should_remesh', 'decimation_mode', 'save_pre_remeshed_model',
    'should_texture', 'enable_pbr', 'texture_model', 'texture_resolution',
    'pose_mode', 'geometry_resolution',
  ];
  return keys.every((k) => String(current[k] ?? '') === String(baseline[k] ?? ''));
}

export function meshySetFormValue(key, value) {
  let formValues = { ...state.formValues, [key]: value };
  // Category flip only adjusts Character/Prop fields — never re-applies the full
  // preset (that used to reset remesh / polycount / topology mid-edit).
  if (key === 'asset_category') {
    const nextCategory = value === 'character' ? 'character' : 'prop';
    const preset = presetForAssetCategory(nextCategory);
    formValues = {
      ...state.formValues,
      asset_category: nextCategory,
      pose_mode: nextCategory === 'character'
        ? (state.formValues.pose_mode || preset.pose_mode || '')
        : '',
      include_objects: nextCategory === 'character'
        ? (state.formValues.include_objects !== false)
        : false,
    };
    if (nextCategory === 'character') {
      const age = loadLastCharacterHeightAge();
      setState({
        formValues,
        characterAge: age,
        rigHeightMeters: getCharacterStatureMetersFromSettings(age, settingsHeightOverrides()),
        rigHeightUserSet: false,
        estimate: null,
        localCreditEstimate: refreshLocalEstimate(formValues),
      });
      return getMeshyUiState();
    }
  }
  // Keep valid combos: if PBR on, force a PBR-capable texture model.
  if (key === 'enable_pbr' && value === true) {
    formValues.should_texture = true;
    if (formValues.texture_model === 'meshy-n1') {
      formValues.texture_model = 'meshy-7';
    }
  }
  if (key === 'should_texture' && value === false) {
    formValues.enable_pbr = false;
  }
  if (key === 'model_type') {
    if (value === 'smart-topology') {
      formValues.ai_model = formValues.ai_model?.startsWith('meshy-t')
        ? formValues.ai_model
        : 'meshy-t2.5';
      formValues.topology = 'triangle';
      formValues.should_remesh = false;
      formValues.decimation_mode = '';
      formValues.save_pre_remeshed_model = false;
    } else if (formValues.ai_model?.startsWith('meshy-t')) {
      formValues.ai_model = 'meshy-7.1';
    }
  }
  if (key === 'ai_model' && String(value).startsWith('meshy-t')) {
    formValues.model_type = 'smart-topology';
    formValues.topology = 'triangle';
    formValues.should_remesh = false;
    formValues.decimation_mode = '';
    formValues.save_pre_remeshed_model = false;
  }
  if (formValues.asset_category !== 'character') {
    formValues.pose_mode = '';
    formValues.include_objects = false;
  }
  setState({
    formValues,
    estimate: null,
    localCreditEstimate: refreshLocalEstimate(formValues),
  });
}

export function meshyApplyPreset(preset = GAME_PROP_PRESET) {
  const formValues = { ...createDefaultMeshyFormValues(), ...preset };
  const patch = {
    formValues,
    estimate: null,
    localCreditEstimate: refreshLocalEstimate(formValues),
  };
  if (formValues.asset_category === 'character') {
    const age = loadLastCharacterHeightAge();
    patch.characterAge = age;
    patch.rigHeightMeters = getCharacterStatureMetersFromSettings(age, settingsHeightOverrides());
    patch.rigHeightUserSet = false;
  }
  setState(patch);
}

/** Apply Game Prop or Character preset by category id. */
export function meshyApplyCategoryPreset(category = 'prop') {
  return meshyApplyPreset(presetForAssetCategory(category));
}

export { GAME_CHARACTER_PRESET, GAME_PROP_PRESET };

export function meshySetReference(ref) {
  setState({
    reference: ref || null,
    estimate: null,
  });
}

export function meshyClearReference() {
  setState({ reference: null, estimate: null });
}

/**
 * Apply a handoff from Project Art / OpenArt without starting generation.
 */
export function meshyApplySeed({
  reference = null,
  settings = null,
  provenance = null,
} = {}) {
  const formValues = settings
    ? { ...createDefaultMeshyFormValues(), ...settings }
    : state.formValues;
  setState({
    reference: reference
      ? { ...reference, provenance: provenance || reference.provenance || null }
      : state.reference,
    formValues,
    estimate: null,
    localCreditEstimate: refreshLocalEstimate(formValues),
    phase: state.status?.ok ? 'ready' : state.phase,
  });
}

export async function meshyUploadReferenceFile(file) {
  const uploaded = await uploadMeshyReference(file);
  meshySetReference({
    stagingPath: uploaded.relativePath,
    previewUrl: uploaded.previewUrl,
    title: file.name,
    source: 'import',
  });
  return uploaded;
}

export async function meshyEstimate() {
  if (!state.reference?.stagingPath && !state.reference?.imageDataUri) {
    const err = new Error('Add a reference image before estimating');
    err.code = 'IMAGE_REQUIRED';
    throw err;
  }
  setState({ busy: true, phase: 'estimating', error: null, errorCode: null });
  try {
    const estimate = await createMeshyEstimate({
      settings: state.formValues,
      imageDataUri: state.reference.imageDataUri || null,
      imageStagingPath: state.reference.stagingPath || null,
      provenance: {
        ...(state.reference.provenance || {}),
        referenceTitle: state.reference.title || null,
        referenceSource: state.reference.source || null,
      },
    });
    setState({
      busy: false,
      phase: 'awaiting_approval',
      estimate,
      localCreditEstimate: refreshLocalEstimate(),
    });
    return estimate;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'ESTIMATE_FAILED',
    });
    throw err;
  }
}

/**
 * Paid generate — requires confirmSpend === true after UI approval dialog.
 */
export async function meshyGenerate({ confirmSpend = false } = {}) {
  if (confirmSpend !== true) {
    const err = new Error('Paid Meshy generation requires explicit spend approval');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  if (!state.estimate?.estimateId) {
    const err = new Error('Estimate required before generate');
    err.code = 'ESTIMATE_REQUIRED';
    throw err;
  }
  setState({ busy: true, phase: 'submitting', error: null, errorCode: null });
  try {
    const submitted = await approveMeshyGeneration({
      estimateId: state.estimate.estimateId,
      confirmSpend: true,
    });
    setState({
      busy: true,
      phase: 'running',
      job: {
        jobId: submitted.jobId,
        taskId: submitted.taskId,
        phase: 'pending',
        status: 'PENDING',
        progress: 0,
        settings: submitted.settings,
        creditsEstimated: submitted.credits,
      },
      estimate: null,
      imported: null,
    });
    return meshyPollUntilSettled(submitted.jobId);
  } catch (err) {
    setState({
      busy: false,
      phase: err.code === 'SPEND_AMBIGUOUS' ? 'failed' : 'failed',
      error: err.message,
      errorCode: err.code || 'GENERATE_FAILED',
    });
    throw err;
  }
}

export async function meshyPollUntilSettled(jobId, { maxMs = 60 * 60 * 1000 } = {}) {
  const started = Date.now();
  let delay = 5000;
  while (Date.now() - started < maxMs) {
    const result = await pollMeshyJob(jobId);
    const job = result.job;
    setState({
      job,
      phase: job.phase === 'succeeded'
        ? 'succeeded'
        : job.phase === 'failed'
          ? 'failed'
          : 'running',
      busy: job.phase !== 'succeeded' && job.phase !== 'failed',
      error: job.error || null,
      errorCode: job.code || null,
    });
    if (job.phase === 'succeeded' || job.phase === 'failed' || job.phase === 'discarded') {
      return job;
    }
    delay = Math.max(2000, Number(result.retryAfterSec) * 1000 || delay);
    await new Promise((r) => setTimeout(r, delay));
  }
  const err = new Error('Timed out waiting for Meshy task — recover the job later with the task ID');
  err.code = 'POLL_TIMEOUT';
  setState({ busy: false, phase: 'failed', error: err.message, errorCode: err.code });
  throw err;
}

export async function meshyImportModel({ name, folder = null, textureFolder = null } = {}) {
  if (!state.job?.jobId) {
    const err = new Error('No Meshy result to import');
    err.code = 'NO_RESULT';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const character = state.formValues?.asset_category === 'character'
      || state.job?.resource === 'rigging';
    const result = await importMeshyMesh({
      jobId: state.job.jobId,
      name: name || state.reference?.title || 'Meshy Model',
      folder,
      textureFolder,
      character,
      heightMeters: character ? effectiveRigHeightMeters() : null,
    });
    const nextJob = result.job || state.job;
    setState({
      busy: false,
      imported: result.asset,
      job: nextJob
        ? {
          ...nextJob,
          importedAssetId: result.asset?.id || nextJob.importedAssetId || null,
          importedAssetName: result.asset?.name || name || nextJob.importedAssetName || null,
        }
        : nextJob,
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'IMPORT_FAILED' });
    throw err;
  }
}

export async function meshyDiscardResult() {
  let seedJob = null;
  if (state.job?.jobId) {
    try {
      const discarded = await discardMeshyJob(state.job.jobId);
      seedJob = discarded?.seedJob || null;
    } catch {
      // ignore
    }
  }
  if (state.rigJob?.jobId && state.rigJob.jobId !== state.job?.jobId) {
    try {
      await discardMeshyJob(state.rigJob.jobId);
    } catch {
      // ignore
    }
  }
  // Discard restores the goblin empty-state mesh when the API could install it.
  if (!seedJob) {
    try {
      const recovered = await recoverMeshyJobs();
      const seedId = recovered?.latestJobId;
      if (seedId) {
        const polled = await recoverMeshyJob({ jobId: seedId });
        if (polled?.job?.seed || polled?.job?.jobId === seedId) seedJob = polled.job;
      }
    } catch {
      // ignore
    }
  }
  setState({
    job: seedJob || null,
    estimate: null,
    imported: null,
    rigEstimate: null,
    rigJob: null,
    phase: seedJob
      ? 'succeeded'
      : (state.status?.ok ? 'ready' : 'idle'),
    busy: false,
    error: null,
    errorCode: null,
  });
}

/**
 * Paid Auto-rig from the current succeeded Image-to-3D job.
 * Requires confirmSpend === true after UI approval.
 * Keeps the Image-to-3D job until the rig succeeds, then swaps preview/import to the rigged GLB.
 */
export async function meshyAutoRig({ confirmSpend = false } = {}) {
  if (confirmSpend !== true) {
    const err = new Error('Paid Meshy Auto-rig requires explicit spend approval');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const imageJob = state.job;
  const settings = rigSourceSettings();
  const localQuote = estimateRiggingCredits(settings);
  if (!localQuote.ok) {
    const err = new Error(localQuote.error || 'Invalid Auto-rig settings');
    err.code = localQuote.code || 'INVALID_MODEL';
    throw err;
  }

  setState({ busy: true, error: null, errorCode: null, phase: 'estimating' });
  try {
    const estimate = await createMeshyRigEstimate({ settings });
    setState({
      rigEstimate: estimate,
      phase: 'submitting',
    });
    const submitted = await approveMeshyRigging({
      estimateId: estimate.estimateId,
      confirmSpend: true,
    });
    setState({
      busy: true,
      phase: 'running',
      rigEstimate: null,
      rigJob: {
        jobId: submitted.jobId,
        taskId: submitted.taskId,
        resource: 'rigging',
        phase: 'pending',
        status: 'PENDING',
        progress: 0,
        settings: submitted.settings,
        creditsEstimated: submitted.credits,
      },
    });

    const started = Date.now();
    const maxMs = 60 * 60 * 1000;
    let delay = 5000;
    let job = null;
    while (Date.now() - started < maxMs) {
      const result = await pollMeshyJob(submitted.jobId);
      job = result.job;
      setState({
        rigJob: job,
        job: imageJob,
        phase: job.phase === 'succeeded'
          ? 'succeeded'
          : job.phase === 'failed'
            ? 'failed'
            : 'running',
        busy: job.phase !== 'succeeded' && job.phase !== 'failed',
        error: job.error || null,
        errorCode: job.code || null,
      });
      if (job.phase === 'succeeded' || job.phase === 'failed' || job.phase === 'discarded') {
        break;
      }
      delay = Math.max(2000, Number(result.retryAfterSec) * 1000 || delay);
      await new Promise((r) => setTimeout(r, delay));
    }
    if (!job || (job.phase !== 'succeeded' && job.phase !== 'failed')) {
      const err = new Error('Timed out waiting for Meshy Auto-rig — recover the task later with the task ID');
      err.code = 'POLL_TIMEOUT';
      setState({ busy: false, phase: 'failed', error: err.message, errorCode: err.code, job: imageJob });
      throw err;
    }
    if (job.phase === 'succeeded') {
      // Swap active result to rigged mesh for preview/import.
      setState({
        job,
        rigJob: job,
        phase: 'succeeded',
        busy: false,
        imported: null,
      });
    }
    return job;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'RIG_FAILED',
      job: imageJob || state.job,
    });
    throw err;
  }
}

export function meshySummarizeRigSettings(settings = rigSourceSettings()) {
  return summarizeRiggingSettings(settings);
}

export function meshyLocalRigCredits(settings = rigSourceSettings()) {
  const quote = estimateRiggingCredits(settings);
  return quote.ok ? quote.credits : null;
}

if (typeof window !== 'undefined') {
  window.__bloodboundMeshyUi = {
    getState: getMeshyUiState,
    connect: meshyConnect,
    estimate: meshyEstimate,
    generate: meshyGenerate,
    autoRig: meshyAutoRig,
  };
}
