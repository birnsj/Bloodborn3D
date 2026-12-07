/**
 * ElevenLabs AI Assets UI store — estimate → approve → generate.
 */
import {
  estimateElevenLabsGeneration,
  estimateElevenLabsTool,
  fetchElevenLabsStatus,
  fetchElevenLabsVoices,
  generateElevenLabs,
  importElevenLabsAudio,
  loginElevenLabs,
  elevenLabsStagingUrl,
  replaceElevenLabsStaging,
  runElevenLabsTool,
  stageElevenLabsSourceFromAsset,
  uploadElevenLabsSource,
} from '../../io/elevenLabsClient.js';
import { trimAudioUrlToWavBlob, validateTrimRegion } from '../../ui/audioWav.js';
import {
  ELEVENLABS_MODES,
  createDefaultDialogueLine,
  createDefaultElevenLabsForm,
  estimateProxyCredits,
  isFileSourceMode,
} from '../../providers/elevenlabs/elevenLabsModels.js';

const LISTENERS = new Set();

const initialForm = () => createDefaultElevenLabsForm();

let state = {
  phase: 'idle', // idle|connecting|ready|estimating|estimated|submitting|running|completed|failed
  busy: false,
  status: null,
  formValues: initialForm(),
  voices: [],
  estimate: null,
  job: null,
  staging: null,
  imported: null,
  transcript: null,
  alignment: null,
  alignText: '',
  error: null,
  errorCode: null,
};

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

function clearEstimatePatch() {
  return {
    estimate: null,
    phase: state.phase === 'estimated' ? 'ready' : state.phase,
  };
}

export function getElevenLabsUiState() {
  return state;
}

export function subscribeElevenLabsUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function __testResetElevenLabsUi() {
  state = {
    phase: 'idle',
    busy: false,
    status: null,
    formValues: initialForm(),
    voices: [],
    estimate: null,
    job: null,
    staging: null,
    imported: null,
    transcript: null,
    alignment: null,
    alignText: '',
    error: null,
    errorCode: null,
  };
  emit();
}

export function elevenLabsSetAlignText(text) {
  return setState({ alignText: String(text ?? '') });
}

export function elevenLabsSetFormValue(key, value) {
  const formValues = { ...state.formValues, [key]: value };
  return setState({
    formValues,
    ...clearEstimatePatch(),
  });
}

export function elevenLabsSetMode(mode) {
  const next = ELEVENLABS_MODES.includes(mode) ? mode : 'speech';
  return setState({
    formValues: {
      ...state.formValues,
      mode: next,
      model: '',
      outputFormat: '',
      // Clear cross-mode leftovers that confuse the next estimate.
      sourceStagingRel: '',
      sourceAssetId: '',
      sourceLabel: '',
      removeBackgroundNoise: false,
      dialogueLines: next === 'dialogue'
        ? (state.formValues.dialogueLines?.length
          ? state.formValues.dialogueLines
          : [createDefaultDialogueLine(state.formValues.voiceId || '')])
        : state.formValues.dialogueLines,
    },
    estimate: null,
    phase: state.status?.ok ? 'ready' : state.phase,
  });
}

export function elevenLabsSetDialogueLine(index, patch) {
  const lines = Array.isArray(state.formValues.dialogueLines)
    ? state.formValues.dialogueLines.map((line, i) => (
      i === index ? { ...line, ...patch } : line
    ))
    : [createDefaultDialogueLine()];
  return elevenLabsSetFormValue('dialogueLines', lines);
}

export function elevenLabsAddDialogueLine() {
  const voiceId = state.formValues.voiceId || state.voices[0]?.id || '';
  const lines = [
    ...(Array.isArray(state.formValues.dialogueLines) ? state.formValues.dialogueLines : []),
    createDefaultDialogueLine(voiceId),
  ];
  return elevenLabsSetFormValue('dialogueLines', lines);
}

export function elevenLabsRemoveDialogueLine(index) {
  const current = Array.isArray(state.formValues.dialogueLines)
    ? state.formValues.dialogueLines
    : [];
  if (current.length <= 1) {
    return elevenLabsSetFormValue('dialogueLines', [createDefaultDialogueLine()]);
  }
  return elevenLabsSetFormValue(
    'dialogueLines',
    current.filter((_, i) => i !== index),
  );
}

export function elevenLabsClearSource() {
  return setState({
    formValues: {
      ...state.formValues,
      sourceStagingRel: '',
      sourceAssetId: '',
      sourceLabel: '',
    },
    ...clearEstimatePatch(),
  });
}

/** @deprecated Prefer elevenLabsSetFormValue('text', …) */
export function elevenLabsSetText(text) {
  return elevenLabsSetFormValue('text', String(text ?? ''));
}

/** @deprecated Prefer elevenLabsSetFormValue('prompt', …) */
export function elevenLabsSetPrompt(prompt) {
  return elevenLabsSetFormValue('prompt', String(prompt ?? ''));
}

/** @deprecated Prefer elevenLabsSetFormValue('voiceId', …) */
export function elevenLabsSetVoiceId(voiceId) {
  return elevenLabsSetFormValue('voiceId', String(voiceId ?? ''));
}

/** @deprecated Prefer elevenLabsSetFormValue('durationSeconds', …) */
export function elevenLabsSetDurationSeconds(value) {
  return elevenLabsSetFormValue(
    'durationSeconds',
    value === '' || value == null ? '' : String(value),
  );
}

function bodyFromState() {
  const form = state.formValues || initialForm();
  const duration = form.durationSeconds === '' || form.durationSeconds == null
    ? null
    : Number(form.durationSeconds);
  return {
    mode: form.mode,
    text: form.text,
    prompt: form.prompt || form.text,
    voiceId: form.voiceId,
    model: form.model,
    outputFormat: form.outputFormat,
    durationSeconds: Number.isFinite(duration) ? duration : null,
    forceInstrumental: Boolean(form.forceInstrumental),
    loop: Boolean(form.loop),
    promptInfluence: form.promptInfluence === '' ? null : form.promptInfluence,
    seed: form.seed === '' ? null : form.seed,
    languageCode: form.languageCode,
    stability: form.stability === '' ? null : form.stability,
    similarityBoost: form.similarityBoost === '' ? null : form.similarityBoost,
    style: form.style === '' ? null : form.style,
    speed: form.speed === '' ? null : form.speed,
    dialogueLines: form.dialogueLines,
    sourceStagingRel: form.sourceStagingRel,
    sourceAssetId: form.sourceAssetId,
    removeBackgroundNoise: Boolean(form.removeBackgroundNoise),
  };
}

export function elevenLabsLocalCreditEstimate() {
  const body = bodyFromState();
  return estimateProxyCredits({
    mode: body.mode,
    text: body.text,
    prompt: body.prompt,
    durationSeconds: body.durationSeconds,
    dialogueLines: body.dialogueLines,
  });
}

function normalizeEstimate(raw) {
  if (!raw) return null;
  const credits = raw.totalCredits ?? raw.proxyCredits ?? null;
  return {
    ...raw,
    totalCredits: credits,
    proxyCredits: credits,
  };
}

export async function elevenLabsRefreshStatus() {
  setState({ busy: true, phase: 'connecting', error: null, errorCode: null });
  try {
    const status = await fetchElevenLabsStatus();
    let voices = state.voices;
    let formValues = state.formValues;
    if (status.ok) {
      try {
        const v = await fetchElevenLabsVoices();
        voices = Array.isArray(v.voices) ? v.voices : [];
      } catch {
        voices = [];
      }
      if (!formValues.voiceId && voices[0]?.id) {
        formValues = { ...formValues, voiceId: voices[0].id };
      }
      const lines = Array.isArray(formValues.dialogueLines) ? formValues.dialogueLines : [];
      if (lines.some((l) => !l.voiceId) && voices[0]?.id) {
        formValues = {
          ...formValues,
          dialogueLines: lines.map((l) => (
            l.voiceId ? l : { ...l, voiceId: voices[0].id }
          )),
        };
      }
    }
    setState({
      busy: false,
      status,
      voices,
      formValues,
      phase: status.ok ? 'ready' : 'failed',
      error: status.ok ? null : (status.error || 'Not connected'),
      errorCode: status.ok ? null : (status.code || 'AUTH_FAILED'),
    });
    return status;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'CLI_FAILED',
      status: { ok: false, code: err.code, error: err.message },
    });
    throw err;
  }
}

export async function elevenLabsLogin() {
  setState({ busy: true, phase: 'connecting', error: null, errorCode: null });
  try {
    await loginElevenLabs();
    return elevenLabsRefreshStatus();
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'AUTH_FAILED',
    });
    throw err;
  }
}

export async function elevenLabsUploadSourceFile(file) {
  if (!file) {
    const err = new Error('No audio file selected');
    err.code = 'INVALID_AUDIO';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const result = await uploadElevenLabsSource(file);
    setState({
      busy: false,
      formValues: {
        ...state.formValues,
        sourceStagingRel: result.stagingRel,
        sourceAssetId: '',
        sourceLabel: result.originalName || file.name || result.stagingRel,
      },
      ...clearEstimatePatch(),
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'UPLOAD_FAILED' });
    throw err;
  }
}

export async function elevenLabsStageFromAsset(assetId, label = '') {
  if (!assetId) {
    const err = new Error('No Sounds asset selected');
    err.code = 'INVALID_ASSET';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const result = await stageElevenLabsSourceFromAsset(assetId);
    setState({
      busy: false,
      formValues: {
        ...state.formValues,
        sourceStagingRel: result.stagingRel,
        sourceAssetId: assetId,
        sourceLabel: label || result.originalName || result.stagingRel,
      },
      ...clearEstimatePatch(),
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'STAGE_FAILED' });
    throw err;
  }
}

export async function elevenLabsEstimate() {
  setState({ busy: true, phase: 'estimating', error: null, errorCode: null });
  try {
    const estimate = normalizeEstimate(await estimateElevenLabsGeneration(bodyFromState()));
    setState({
      busy: false,
      estimate,
      phase: 'estimated',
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

export async function elevenLabsGenerate({ confirmSpend = false } = {}) {
  if (!confirmSpend) {
    const err = new Error('confirmSpend:true is required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  let estimate = state.estimate;
  if (!estimate?.estimateId) {
    estimate = await elevenLabsEstimate();
  }
  setState({ busy: true, phase: 'submitting', error: null, errorCode: null });
  try {
    const result = await generateElevenLabs({
      estimateId: estimate.estimateId,
      confirmSpend: true,
    });
    setState({
      busy: false,
      phase: 'completed',
      job: result.job,
      staging: result.staging,
      estimate: null,
      imported: null,
      transcript: null,
      alignment: null,
    });
    return result;
  } catch (err) {
    setState({
      busy: false,
      phase: 'failed',
      error: err.message,
      errorCode: err.code || 'GENERATE_FAILED',
    });
    throw err;
  }
}

export async function elevenLabsApplyTrim({
  startSec,
  endSec,
  fadeInMs = 0,
  fadeOutMs = 0,
  durationSec = null,
} = {}) {
  const stagingRel = state.staging?.rel;
  if (!stagingRel) {
    const err = new Error('No staged audio to trim');
    err.code = 'NO_STAGING';
    throw err;
  }
  const check = validateTrimRegion(startSec, endSec, durationSec ?? endSec);
  if (!check.ok) {
    const err = new Error(check.error);
    err.code = 'INVALID_REGION';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const url = elevenLabsStagingUrl(stagingRel);
    const { blob } = await trimAudioUrlToWavBlob(url, {
      startSec: check.start,
      endSec: check.end,
      fadeInMs,
      fadeOutMs,
    });
    const file = new File([blob], 'trim.wav', { type: 'audio/wav' });
    const result = await replaceElevenLabsStaging(file, { replaceOf: stagingRel });
    setState({
      busy: false,
      staging: result.staging || {
        rel: result.stagingRel,
        path: result.path,
        url: result.url,
      },
      imported: null,
    });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'TRIM_FAILED' });
    throw err;
  }
}

function extractTranscriptText(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') return raw;
  if (typeof raw.text === 'string') return raw.text;
  if (typeof raw.transcript === 'string') return raw.transcript;
  if (Array.isArray(raw.transcripts)) {
    return raw.transcripts.map((t) => t?.text || '').filter(Boolean).join('\n');
  }
  return JSON.stringify(raw, null, 2);
}

function extractAlignmentWords(raw) {
  if (!raw) return [];
  const words = raw.words || raw.alignment?.words || raw.characters || null;
  if (!Array.isArray(words)) return [];
  return words.map((w) => ({
    text: w.text || w.word || w.character || '',
    start: w.start ?? w.start_time ?? w.startSec ?? null,
    end: w.end ?? w.end_time ?? w.endSec ?? null,
  })).filter((w) => w.text);
}

export async function elevenLabsTranscribe({ confirmSpend = false } = {}) {
  if (!confirmSpend) {
    const err = new Error('confirmSpend:true is required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const stagingRel = state.staging?.rel;
  if (!stagingRel) {
    const err = new Error('No staged audio to transcribe');
    err.code = 'NO_STAGING';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const estimate = await estimateElevenLabsTool({
      tool: 'stt',
      sourceStagingRel: stagingRel,
    });
    const result = await runElevenLabsTool({
      estimateId: estimate.estimateId,
      confirmSpend: true,
    });
    const text = extractTranscriptText(result.result);
    setState({
      busy: false,
      transcript: text,
      alignText: state.alignText || text,
    });
    return { ...result, text };
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'STT_FAILED' });
    throw err;
  }
}

export async function elevenLabsAlign({ confirmSpend = false, text = null } = {}) {
  if (!confirmSpend) {
    const err = new Error('confirmSpend:true is required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const stagingRel = state.staging?.rel;
  if (!stagingRel) {
    const err = new Error('No staged audio to align');
    err.code = 'NO_STAGING';
    throw err;
  }
  const alignText = String(text ?? state.alignText ?? '').trim();
  if (!alignText) {
    const err = new Error('Alignment text is required');
    err.code = 'INVALID_ALIGN_TEXT';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const estimate = await estimateElevenLabsTool({
      tool: 'align',
      sourceStagingRel: stagingRel,
      text: alignText,
    });
    const result = await runElevenLabsTool({
      estimateId: estimate.estimateId,
      confirmSpend: true,
    });
    const words = extractAlignmentWords(result.result);
    setState({
      busy: false,
      alignment: { words, raw: result.result },
      alignText,
    });
    return { ...result, words };
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'ALIGN_FAILED' });
    throw err;
  }
}

export async function elevenLabsImportAudio(assetName = null, { folder = null } = {}) {
  const stagingName = state.staging?.rel;
  if (!stagingName) {
    const err = new Error('No staged audio to import');
    err.code = 'NO_STAGING';
    throw err;
  }
  setState({ busy: true, error: null, errorCode: null });
  try {
    const result = await importElevenLabsAudio({
      stagingName,
      assetName,
      folder: folder || 'Sounds',
      tags: ['elevenlabs', state.formValues?.mode || 'speech'],
      meta: {
        mode: state.formValues?.mode || 'speech',
        fingerprint: state.job?.fingerprint || null,
      },
    });
    setState({ busy: false, imported: result.asset });
    return result;
  } catch (err) {
    setState({ busy: false, error: err.message, errorCode: err.code || 'IMPORT_FAILED' });
    throw err;
  }
}

export function elevenLabsPreviewUrl() {
  return elevenLabsStagingUrl(state.staging?.rel) || null;
}

export function elevenLabsCanEstimateLocally() {
  const form = state.formValues || initialForm();
  const mode = form.mode || 'speech';
  if (mode === 'dialogue') {
    const lines = Array.isArray(form.dialogueLines) ? form.dialogueLines : [];
    return lines.some((l) => String(l?.text || '').trim() && String(l?.voiceId || '').trim());
  }
  if (isFileSourceMode(mode)) {
    if (!form.sourceStagingRel) return false;
    if (mode === 'sts' && !String(form.voiceId || '').trim()) return false;
    return true;
  }
  if (mode === 'speech') return Boolean(String(form.text || '').trim());
  return Boolean(String(form.prompt || form.text || '').trim());
}
