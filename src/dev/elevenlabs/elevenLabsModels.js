/**
 * Browser-safe ElevenLabs generation helpers and curated option lists (no Node / CLI).
 */

export const ELEVENLABS_MODES = Object.freeze([
  'speech',
  'music',
  'sfx',
  'dialogue',
  'sts',
  'isolation',
]);

export const ELEVENLABS_MODE_OPTIONS = Object.freeze([
  { id: 'speech', label: 'Speech' },
  { id: 'music', label: 'Music' },
  { id: 'sfx', label: 'Sound Effects' },
  { id: 'dialogue', label: 'Dialogue' },
  { id: 'sts', label: 'Speech-to-Speech' },
  { id: 'isolation', label: 'Audio Isolation' },
]);

export const MAX_DIALOGUE_VOICES = 10;

/** Common TTS models (from `elevenlabs models list`). */
export const SPEECH_MODELS = Object.freeze([
  { id: '', label: 'Default (account)' },
  { id: 'eleven_multilingual_v2', label: 'Multilingual v2' },
  { id: 'eleven_turbo_v2_5', label: 'Turbo v2.5' },
  { id: 'eleven_flash_v2_5', label: 'Flash v2.5' },
  { id: 'eleven_v3', label: 'Eleven v3' },
  { id: 'eleven_v4', label: 'Eleven v4' },
  { id: 'eleven_v4_turbo', label: 'Eleven v4 Turbo' },
]);

export const MUSIC_MODELS = Object.freeze([
  { id: '', label: 'Default (account)' },
  { id: 'music_v1', label: 'Music v1' },
  { id: 'music_v2', label: 'Music v2' },
  { id: 'music_v2_5', label: 'Music v2.5' },
]);

export const SFX_MODELS = Object.freeze([
  { id: '', label: 'Default (account)' },
  { id: 'eleven_text_to_sound_v2', label: 'Sound Effects v2' },
  { id: 'eleven_text_to_sound_v3', label: 'Sound Effects v3' },
]);

/** Practical output formats for editor import (MP3 / WAV). */
export const AUDIO_OUTPUT_FORMATS = Object.freeze([
  { id: '', label: 'Default (CLI / API)' },
  { id: 'mp3_44100_128', label: 'MP3 44.1 kHz · 128 kbps' },
  { id: 'mp3_44100_192', label: 'MP3 44.1 kHz · 192 kbps' },
  { id: 'wav_44100', label: 'WAV 44.1 kHz' },
  { id: 'auto', label: 'Auto (music)', modes: ['music'] },
]);

export function isFileSourceMode(mode) {
  return mode === 'sts' || mode === 'isolation';
}

export function modelsForMode(mode) {
  if (mode === 'music') return MUSIC_MODELS;
  if (mode === 'sfx') return SFX_MODELS;
  if (mode === 'isolation') return [{ id: '', label: 'Default (account)' }];
  // speech, dialogue, sts share TTS-ish model list
  return SPEECH_MODELS;
}

export function outputFormatsForMode(mode) {
  if (mode === 'isolation') {
    return AUDIO_OUTPUT_FORMATS.filter((f) => !f.id || f.id.startsWith('mp3') || f.id.startsWith('wav'));
  }
  return AUDIO_OUTPUT_FORMATS.filter((f) => !f.modes || f.modes.includes(mode));
}

export function extensionForOutputFormat(format) {
  const f = String(format || '').toLowerCase();
  if (f.startsWith('wav')) return '.wav';
  if (f.startsWith('pcm')) return '.wav';
  return '.mp3';
}

export function createDefaultDialogueLine(voiceId = '') {
  return { text: '', voiceId: String(voiceId || '') };
}

export function createDefaultElevenLabsForm() {
  return {
    mode: 'speech',
    text: '',
    prompt: '',
    voiceId: '',
    model: '',
    outputFormat: '',
    durationSeconds: '',
    forceInstrumental: false,
    loop: false,
    promptInfluence: '',
    seed: '',
    languageCode: '',
    stability: '',
    similarityBoost: '',
    style: '',
    speed: '',
    dialogueLines: [createDefaultDialogueLine()],
    sourceStagingRel: '',
    sourceAssetId: '',
    sourceLabel: '',
    removeBackgroundNoise: false,
  };
}

/** Proxy credit estimate (not official billing — verify against ElevenLabs). */
export function estimateProxyCredits({
  mode,
  text = '',
  prompt = '',
  durationSeconds = null,
  dialogueLines = null,
} = {}) {
  const m = ELEVENLABS_MODES.includes(mode) ? mode : 'speech';
  if (m === 'speech') {
    const chars = String(text || prompt || '').trim().length;
    return Math.max(1, Math.ceil(chars / 100));
  }
  if (m === 'music') {
    const secs = Number(durationSeconds);
    const length = Number.isFinite(secs) && secs > 0 ? secs : 30;
    return Math.max(5, Math.ceil(length / 5) * 5);
  }
  if (m === 'sfx') {
    const secs = Number(durationSeconds);
    const length = Number.isFinite(secs) && secs > 0 ? secs : 5;
    return Math.max(2, Math.ceil(length));
  }
  if (m === 'dialogue') {
    const lines = Array.isArray(dialogueLines) ? dialogueLines : [];
    const chars = lines.reduce((sum, line) => sum + String(line?.text || '').trim().length, 0);
    return Math.max(1, Math.ceil(chars / 100));
  }
  if (m === 'sts') return 8;
  // isolation
  return 4;
}

export function summarizeElevenLabsSettings(form) {
  const mode = form?.mode || 'speech';
  const lines = [`Mode: ${mode}`];
  if (mode === 'speech') {
    lines.push(`Voice: ${form.voiceId || '(default)'}`);
    if (form.model) lines.push(`Model: ${form.model}`);
    if (form.outputFormat) lines.push(`Format: ${form.outputFormat}`);
    if (form.languageCode) lines.push(`Language: ${form.languageCode}`);
  } else if (mode === 'music') {
    if (form.model) lines.push(`Model: ${form.model}`);
    if (form.durationSeconds) lines.push(`Duration: ${form.durationSeconds}s`);
    if (form.forceInstrumental) lines.push('Instrumental: yes');
    if (form.outputFormat) lines.push(`Format: ${form.outputFormat}`);
  } else if (mode === 'sfx') {
    if (form.model) lines.push(`Model: ${form.model}`);
    if (form.durationSeconds) lines.push(`Duration: ${form.durationSeconds}s`);
    if (form.loop) lines.push('Loop: yes');
    if (form.promptInfluence !== '' && form.promptInfluence != null) {
      lines.push(`Prompt influence: ${form.promptInfluence}`);
    }
    if (form.outputFormat) lines.push(`Format: ${form.outputFormat}`);
  } else if (mode === 'dialogue') {
    const dl = Array.isArray(form.dialogueLines) ? form.dialogueLines : [];
    const filled = dl.filter((l) => String(l?.text || '').trim());
    lines.push(`Lines: ${filled.length}`);
    const voices = new Set(filled.map((l) => l.voiceId).filter(Boolean));
    lines.push(`Voices: ${voices.size || 0}`);
    if (form.model) lines.push(`Model: ${form.model}`);
    if (form.outputFormat) lines.push(`Format: ${form.outputFormat}`);
  } else if (mode === 'sts') {
    lines.push(`Source: ${form.sourceLabel || form.sourceStagingRel || '(none)'}`);
    lines.push(`Target voice: ${form.voiceId || '(required)'}`);
    if (form.removeBackgroundNoise) lines.push('Remove background noise: yes');
    if (form.model) lines.push(`Model: ${form.model}`);
    if (form.outputFormat) lines.push(`Format: ${form.outputFormat}`);
  } else if (mode === 'isolation') {
    lines.push(`Source: ${form.sourceLabel || form.sourceStagingRel || '(none)'}`);
  }
  return lines;
}
