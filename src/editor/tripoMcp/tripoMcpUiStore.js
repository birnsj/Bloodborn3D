/**
 * Tripo Studio MCP UI store — separate from CLI Tripo.
 */
import {
  createDefaultTripoMcpFormValues,
  estimateTripoMcpCredits,
  getTripoMcpMode,
  isTripoMcpGenerationMode,
  normalizeTripoMcpGenerateTextureQuality,
  tripoMcpPresetForCategory,
} from '../../providers/tripoMcp/tripoMcpModels.js';
import {
  estimateTripoMcp,
  fetchTripoMcpJob,
  fetchTripoMcpStatus,
  generateTripoMcp,
  importTripoMcpMesh,
  loginTripoMcp,
  logoutTripoMcp,
  recoverLatestTripoMcpJob,
  tripoMcpStagingFileUrl,
  uploadTripoMcpReference,
} from '../../io/tripoMcpClient.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTripoMcpJob(jobId, {
  timeoutMs = 15 * 60 * 1000,
  taskId = null,
  mode = null,
} = {}) {
  const started = Date.now();
  let knownTaskId = taskId || state.job?.taskId || null;
  let knownMode = mode || state.job?.mode || state.formValues?.mode || null;
  while (Date.now() - started < timeoutMs) {
    let result;
    try {
      result = await fetchTripoMcpJob(jobId, {
        taskId: knownTaskId,
        mode: knownMode,
        form: state.formValues,
      });
    } catch (err) {
      // In-memory job lost after Vite reload — re-fetch (API loads this jobId from disk,
      // or re-exports the Studio task). Do not substitute a different "latest" mesh.
      if (err.code === 'JOB_NOT_FOUND' && knownTaskId) {
        result = await fetchTripoMcpJob(null, {
          taskId: knownTaskId,
          mode: knownMode,
          form: state.formValues,
        });
      } else {
        throw err;
      }
    }
    const job = result.job || result;
    if (job?.taskId) knownTaskId = job.taskId;
    if (job?.mode) knownMode = job.mode;
    setState({
      job,
      busy: job.phase === 'running'
        || job.phase === 'submitting'
        || job.phase === 'exporting',
    });
    if (job.phase === 'succeeded') {
      setState({
        busy: false,
        job,
        estimate: null,
        localCreditEstimate: estimateTripoMcpCredits(state.formValues),
      });
      return job;
    }
    if (job.phase === 'failed') {
      const err = new Error(job.error || 'Tripo Studio generation failed');
      err.code = job.errorCode || 'GENERATE_FAILED';
      setState({ busy: false, job, error: err.message, errorCode: err.code });
      throw err;
    }
    await sleep(2000);
  }
  const err = new Error('Timed out waiting for Tripo Studio job');
  err.code = 'POLL_TIMEOUT';
  setState({ busy: false, error: err.message, errorCode: err.code });
  throw err;
}

const LISTENERS = new Set();

let state = {
  busy: false,
  connected: false,
  tools: [],
  error: null,
  errorCode: null,
  authorizationUrl: null,
  needsAuth: false,
  formValues: createDefaultTripoMcpFormValues(),
  reference: null,
  /** @type {Record<string, object|null>} */
  viewReferences: { front: null, left: null, right: null, back: null },
  estimate: null,
  localCreditEstimate: estimateTripoMcpCredits(createDefaultTripoMcpFormValues()),
  job: null,
};

function emit() {
  const snap = getTripoMcpUiState();
  for (const fn of LISTENERS) fn(snap);
}

function setState(patch) {
  state = { ...state, ...patch };
  emit();
}

export function getTripoMcpUiState() {
  return {
    ...state,
    formValues: { ...state.formValues },
    viewReferences: { ...state.viewReferences },
  };
}

export function subscribeTripoMcpUi(fn) {
  LISTENERS.add(fn);
  return () => LISTENERS.delete(fn);
}

export function tripoMcpSetMode(modeId) {
  const mode = getTripoMcpMode(modeId);
  const formValues = { ...state.formValues, mode: mode.id };
  setState({
    formValues,
    estimate: null,
    localCreditEstimate: estimateTripoMcpCredits(formValues),
  });
}

export function tripoMcpSetFormValue(key, value) {
  const next = key === 'texture_quality'
    ? normalizeTripoMcpGenerateTextureQuality(value)
    : value;
  let formValues = { ...state.formValues, [key]: next };
  if (key === 'asset_category') {
    const category = value === 'character' ? 'character' : 'prop';
    const preset = tripoMcpPresetForCategory(category);
    formValues = {
      ...state.formValues,
      ...preset,
      mode: state.formValues.mode,
      prompt: state.formValues.prompt,
      asset_category: category,
      // Pose is Character-only (same as CLI Tripo).
      pose_mode: category === 'character' ? (state.formValues.pose_mode || '') : '',
    };
  }
  if (key === 'family') {
    // Keep model_version coherent with family when switching.
    if (value === 'smart_mesh' && !String(formValues.model_version || '').includes('Nexus')) {
      formValues.model_version = 'Nexus-v1.0-20260214';
    }
    if (value === 'hd' && String(formValues.model_version || '').includes('Nexus')) {
      formValues.model_version = 'v3.1-20260211';
    }
  }
  // Migrate any stale 2k/4k/8k still sitting on the form from older sessions.
  formValues.texture_quality = normalizeTripoMcpGenerateTextureQuality(formValues.texture_quality);
  setState({
    formValues,
    estimate: null,
    localCreditEstimate: estimateTripoMcpCredits(formValues),
  });
}

export function tripoMcpApplyPreset(preset) {
  if (!preset) return;
  const formValues = {
    ...state.formValues,
    ...preset,
    mode: state.formValues.mode,
    prompt: state.formValues.prompt,
  };
  setState({
    formValues,
    estimate: null,
    localCreditEstimate: estimateTripoMcpCredits(formValues),
  });
}

/**
 * Reload the last staged Studio GLB (survives page refresh / Vite restart).
 */
export async function tripoMcpRefreshStagingJob() {
  try {
    // Keep an in-session generate in Results; recover-latest is always the goblin seed.
    const current = state.job;
    if (
      current
      && !current.seed
      && current.phase === 'succeeded'
      && current.relativePath
    ) {
      return current;
    }
    const recovered = await recoverLatestTripoMcpJob();
    const job = recovered?.job || null;
    if (!job?.relativePath) return null;
    const patch = { job };
    if (job.form && typeof job.form === 'object') {
      patch.formValues = {
        ...state.formValues,
        ...job.form,
        mode: state.formValues.mode || job.form.mode || job.mode,
      };
    }
    setState(patch);
    return job;
  } catch {
    return null;
  }
}

export async function tripoMcpConnect() {
  setState({ busy: true, error: null, errorCode: null });
  try {
    const status = await fetchTripoMcpStatus();
    const connected = Boolean(status.connected);
    // Always try disk recover — in-memory JOBS die on reload even while OAuth stays.
    let job = state.job;
    try {
      const refreshed = await tripoMcpRefreshStagingJob();
      if (refreshed) job = refreshed;
    } catch {
      /* keep memory job */
    }
    setState({
      busy: false,
      connected,
      tools: status.tools || [],
      job: job || state.job || null,
      error: connected ? null : (status.error || null),
      errorCode: connected ? null : (status.code || null),
      authorizationUrl: connected ? null : state.authorizationUrl,
      needsAuth: connected ? false : state.needsAuth,
    });
    return status;
  } catch (err) {
    setState({
      busy: false,
      connected: false,
      error: err.message,
      errorCode: err.code || 'STATUS_FAILED',
    });
    throw err;
  }
}

export async function tripoMcpLogin() {
  setState({ busy: true, error: null, errorCode: null, authorizationUrl: null });
  try {
    const result = await loginTripoMcp();
    if (result.authorizationUrl) {
      setState({
        busy: false,
        connected: false,
        needsAuth: true,
        authorizationUrl: result.authorizationUrl,
      });
      return result;
    }
    setState({
      busy: false,
      connected: Boolean(result.connected),
      tools: result.tools || [],
      authorizationUrl: null,
    });
    return result;
  } catch (err) {
    setState({
      busy: false,
      error: err.message,
      errorCode: err.code || 'LOGIN_FAILED',
    });
    throw err;
  }
}

export async function tripoMcpLogout() {
  setState({ busy: true, error: null });
  try {
    await logoutTripoMcp();
    setState({
      busy: false,
      connected: false,
      tools: [],
      authorizationUrl: null,
      estimate: null,
      job: null,
    });
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'LOGOUT_FAILED' });
    throw err;
  }
}

function revokePreviewUrl(url) {
  if (url && String(url).startsWith('blob:')) URL.revokeObjectURL(url);
}

/** Set the active Studio reference (and front multiview slot) without re-uploading. */
export function tripoMcpSetReference(reference, slot = null) {
  const next = reference
    ? {
      name: reference.name || reference.title || 'reference',
      title: reference.title || reference.name || 'Reference',
      absolutePath: reference.absolutePath || null,
      relativePath: reference.relativePath || reference.stagingPath || null,
      previewUrl: reference.previewUrl || null,
      source: reference.source || null,
      provenance: reference.provenance || null,
    }
    : null;
  if (slot && ['front', 'left', 'right', 'back'].includes(slot)) {
    revokePreviewUrl(state.viewReferences?.[slot]?.previewUrl);
    const viewReferences = { ...state.viewReferences, [slot]: next };
    setState({
      viewReferences,
      reference: slot === 'front' ? next : state.reference,
      estimate: null,
    });
    return;
  }
  revokePreviewUrl(state.reference?.previewUrl);
  setState({
    reference: next,
    viewReferences: next
      ? { ...state.viewReferences, front: next }
      : state.viewReferences,
    estimate: null,
  });
}

export async function tripoMcpUploadReferenceFile(file, slot = null) {
  setState({ busy: true, error: null });
  try {
    const uploaded = await uploadTripoMcpReference(file);
    const reference = {
      name: file.name,
      title: file.name,
      absolutePath: uploaded.absolutePath,
      relativePath: uploaded.relativePath,
      previewUrl: URL.createObjectURL(file),
    };
    if (slot && ['front', 'left', 'right', 'back'].includes(slot)) {
      revokePreviewUrl(state.viewReferences?.[slot]?.previewUrl);
      setState({
        busy: false,
        viewReferences: { ...state.viewReferences, [slot]: reference },
        reference: slot === 'front' ? reference : state.reference,
        estimate: null,
      });
    } else {
      revokePreviewUrl(state.reference?.previewUrl);
      setState({
        busy: false,
        reference,
        viewReferences: { ...state.viewReferences, front: reference },
        estimate: null,
      });
    }
    return reference;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'UPLOAD_FAILED' });
    throw err;
  }
}

export function tripoMcpClearReference(slot = null) {
  if (slot && ['front', 'left', 'right', 'back'].includes(slot)) {
    revokePreviewUrl(state.viewReferences?.[slot]?.previewUrl);
    const viewReferences = { ...state.viewReferences, [slot]: null };
    setState({
      viewReferences,
      reference: slot === 'front' ? null : state.reference,
      estimate: null,
    });
    return;
  }
  revokePreviewUrl(state.reference?.previewUrl);
  setState({
    reference: null,
    viewReferences: { ...state.viewReferences, front: null },
    estimate: null,
  });
}

export async function tripoMcpEstimate() {
  setState({ busy: true, error: null });
  try {
    const estimate = await estimateTripoMcp(state.formValues);
    setState({ busy: false, estimate });
    return estimate;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'ESTIMATE_FAILED' });
    throw err;
  }
}

export async function tripoMcpGenerate({ confirmSpend = false } = {}) {
  if (!state.estimate?.estimateId) {
    const err = new Error('Run Estimate before Generate');
    err.code = 'NO_ESTIMATE';
    throw err;
  }
  const mode = getTripoMcpMode(state.formValues.mode);
  if (mode.needsImage && !state.reference?.absolutePath && !state.viewReferences?.front?.absolutePath) {
    const err = new Error(`Add a reference image for ${mode.label}`);
    err.code = 'MISSING_REFERENCE';
    throw err;
  }
  if (mode.needsMultiview && !(state.viewReferences?.front?.absolutePath || state.reference?.absolutePath)) {
    const err = new Error('Multiview to 3D needs a front view image');
    err.code = 'MISSING_FRONT';
    throw err;
  }
  if (mode.needsModel && !state.job?.modelId) {
    const err = new Error(`${mode.label} needs a succeeded Studio model first (generate a mesh, then switch Mode).`);
    err.code = 'MISSING_MODEL';
    throw err;
  }
  setState({
    busy: true,
    error: null,
    job: {
      phase: 'submitting',
      message: 'Starting Tripo Studio…',
      mode: mode.id,
    },
  });
  try {
    const viewPaths = mode.needsMultiview
      ? {
        front: state.viewReferences?.front?.absolutePath || state.reference?.absolutePath || null,
        left: state.viewReferences?.left?.absolutePath || null,
        right: state.viewReferences?.right?.absolutePath || null,
        back: state.viewReferences?.back?.absolutePath || null,
      }
      : null;
    const result = await generateTripoMcp({
      estimateId: state.estimate.estimateId,
      confirmSpend,
      referencePath: state.reference?.absolutePath
        || state.viewReferences?.front?.absolutePath
        || '',
      viewPaths,
      sourceModelId: mode.needsModel ? (state.job?.modelId || null) : null,
    });
    const job = result.job || result;
    setState({ busy: true, job });
    if (job.phase === 'succeeded') {
      setState({
        busy: false,
        job,
        estimate: null,
        localCreditEstimate: estimateTripoMcpCredits(state.formValues),
      });
      return job;
    }
    if (job.phase === 'failed') {
      const err = new Error(job.error || 'Tripo Studio generation failed');
      err.code = job.errorCode || 'GENERATE_FAILED';
      setState({ busy: false, job, error: err.message, errorCode: err.code });
      throw err;
    }
    return waitForTripoMcpJob(job.id, { taskId: job.taskId, mode: job.mode });
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'GENERATE_FAILED' });
    throw err;
  }
}

/** Result Auto-rig: estimate + generate with mode=rig against current modelId. */
export async function tripoMcpAutoRig({ confirmSpend = false } = {}) {
  if (!state.job?.modelId) {
    const err = new Error('Auto-rig needs a succeeded Studio mesh');
    err.code = 'MISSING_MODEL';
    throw err;
  }
  const formValues = {
    ...state.formValues,
    mode: 'rig',
  };
  setState({ busy: true, error: null, formValues });
  try {
    const estimate = await estimateTripoMcp(formValues);
    if (!confirmSpend) {
      setState({ busy: false, estimate });
      return { needsConfirm: true, estimate };
    }
    const result = await generateTripoMcp({
      estimateId: estimate.estimateId,
      confirmSpend: true,
      sourceModelId: state.job.modelId,
    });
    let job = result.job || result;
    setState({ busy: true, job, formValues });
    if (job.phase !== 'succeeded' && job.phase !== 'failed') {
      job = await waitForTripoMcpJob(job.id);
    }
    if (job.phase === 'failed') {
      const err = new Error(job.error || 'Auto-rig failed');
      err.code = job.errorCode || 'RIG_FAILED';
      throw err;
    }
    setState({
      busy: false,
      job,
      estimate: null,
      formValues,
      localCreditEstimate: estimateTripoMcpCredits(formValues),
    });
    return { needsConfirm: false, job };
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'RIG_FAILED' });
    throw err;
  }
}

export async function tripoMcpImportMesh({ name, folder = null } = {}) {
  const job = state.job;
  if (!job?.relativePath) {
    const err = new Error('No succeeded mesh to import');
    err.code = 'NO_MESH';
    throw err;
  }
  const isCharacter = state.formValues?.asset_category === 'character'
    || job.form?.asset_category === 'character'
    || job.mode === 'rig'
    || job.mode === 'retarget';
  const heightMeters = Number(
    state.formValues?.character_height_meters ?? job.form?.character_height_meters,
  );
  setState({ busy: true, error: null });
  try {
    const result = await importTripoMcpMesh({
      relativePath: job.relativePath,
      name: name || 'Tripo Studio Model',
      folder,
      character: isCharacter,
      heightMeters: isCharacter && Number.isFinite(heightMeters) && heightMeters > 0.1
        ? heightMeters
        : null,
      meshyFacingYaw: job.meshyFacingYaw === true,
      meshyFacingYawVersion: job.meshyFacingYawVersion || 0,
    });
    setState({ busy: false });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'IMPORT_FAILED' });
    throw err;
  }
}

export function tripoMcpJobPreviewUrl() {
  const job = state.job;
  if (!job) return null;
  if (job.previewUrl && !job.relativePath) return job.previewUrl;
  if (job.relativePath) {
    return tripoMcpStagingFileUrl(job.relativePath, {
      cacheBust: job.updatedAt || job.meshyFacingYawVersion || Date.now(),
    });
  }
  return job.previewUrl || null;
}

/** Refresh Adult height / facing bake on the current staged Studio mesh. */
export async function tripoMcpRefreshStagingNormalize() {
  if (!state.job?.relativePath) {
    return tripoMcpRefreshStagingJob();
  }
  const job = state.job;
  if (!job?.id) return job;
  const result = await fetchTripoMcpJob(job.id, {
    taskId: job.taskId,
    mode: job.mode,
    form: state.formValues,
  });
  const next = result.job || result;
  setState({ job: next });
  return next;
}

export function tripoMcpHasMeshInput() {
  return Boolean(state.job?.modelId);
}

export { isTripoMcpGenerationMode };
